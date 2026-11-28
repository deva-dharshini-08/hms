/**
 * Nurse Doctor Instructions Tab (Attending Physician Orders & Clinical Directives)
 * 
 * Aligned with official HMS Feature Specification v1.1:
 * - Real MongoDB persistence via /api/v1/nurse/instructions
 * - Multi-field search (Patient, UHID, instruction directive, doctor, department, ward)
 * - Filtering by status (Active/Pending, Acknowledged, In Progress, Completed, Cancelled)
 * - Priority tagging (STAT animated pulse, Urgent, Routine)
 * - Complete clinical lifecycle: Acknowledge -> In Progress -> Complete / Cancel
 * - Connected workflows: Create Linked Care Task, Record Vitals, Open eMAR, Log SOAP Note
 * - Detailed clinical drawer with patient summary, allergies, and audit trail
 * - Responsive layout: 390px, 768px, 1024px, 1440px
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Stethoscope,
  CheckCircle2,
  AlertTriangle,
  Clock,
  RefreshCw,
  Check,
  FileCheck,
  Search,
  Filter,
  X,
  Plus,
  Play,
  Ban,
  ClipboardList,
  Activity,
  Pill,
  FileText,
  User,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';

export default function NurseDoctorInstructionsTab({ onNavigateTab }) {
  const [instructions, setInstructions] = useState([]);
  const [inpatients, setInpatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [patientFilter, setPatientFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');

  // Processing & Feedback
  const [processingId, setProcessingId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  // Modals & Drawers
  const [selectedInstruction, setSelectedInstruction] = useState(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [actionModal, setActionModal] = useState(null); // { type: 'complete' | 'cancel' | 'acknowledge' | 'start' | 'create-task', item: obj }
  const [actionNotes, setActionNotes] = useState('');
  const [submittingAction, setSubmittingAction] = useState(false);

  // New Order Form
  const [newOrder, setNewOrder] = useState({
    patientId: '',
    patientName: '',
    roomBed: '',
    ward: 'Ward 3A - Medical',
    department: 'General Medicine',
    priority: 'Routine',
    type: 'Diagnostic / Neuro',
    instruction: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [instRes, inpatientsRes] = await Promise.all([
        nurseService.getDoctorInstructions({
          status: statusFilter || undefined,
          priority: priorityFilter || undefined,
          patientId: patientFilter || undefined,
          ward: wardFilter || undefined,
          search: searchQuery.trim() || undefined,
        }),
        nurseService.getInpatients(),
      ]);

      const list = instRes.data || [];
      const patients = inpatientsRes.data || [];

      setInstructions(list);
      setInpatients(patients);

      if (patients.length > 0 && !newOrder.patientId) {
        const first = patients[0];
        setNewOrder((prev) => ({
          ...prev,
          patientId: first.patientId,
          patientName: first.patientName || first.name,
          roomBed: `${first.bed} (${first.room})`,
          ward: first.ward || 'Ward 3A - Medical',
        }));
      }

      // Update selected instruction if currently open
      if (selectedInstruction) {
        const updated = list.find((i) => i.id === selectedInstruction.id || i._id === selectedInstruction.id);
        if (updated) setSelectedInstruction(updated);
      }
    } catch (err) {
      console.error('Failed to load doctor instructions:', err);
      setError(err.message || 'Unable to retrieve attending physician orders.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, priorityFilter, patientFilter, wardFilter, searchQuery, newOrder.patientId, selectedInstruction]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle Acknowledgement
  const handleAcknowledge = async (item, notes = '') => {
    setProcessingId(item.id || item._id);
    setFeedback(null);
    try {
      await nurseService.acknowledgeInstruction(item.id || item._id, notes);
      setFeedback({
        type: 'success',
        text: `Doctor order for ${item.patientName} acknowledged.`,
      });
      setActionModal(null);
      setActionNotes('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to acknowledge instruction.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Handle Start / In-Progress
  const handleStart = async (item, notes = '') => {
    setProcessingId(item.id || item._id);
    setFeedback(null);
    try {
      await nurseService.startInstruction(item.id || item._id, notes);
      setFeedback({
        type: 'success',
        text: `Doctor order for ${item.patientName} marked in progress.`,
      });
      setActionModal(null);
      setActionNotes('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to start instruction.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Handle Complete
  const handleComplete = async (item, notes = '') => {
    setProcessingId(item.id || item._id);
    setFeedback(null);
    try {
      await nurseService.completeInstruction(item.id || item._id, notes);
      setFeedback({
        type: 'success',
        text: `Doctor order for ${item.patientName} fulfilled and marked Completed.`,
      });
      setActionModal(null);
      setActionNotes('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to complete instruction.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Handle Cancel
  const handleCancel = async (item, reason) => {
    if (!reason || !reason.trim()) {
      setFeedback({ type: 'error', text: 'Cancellation reason is strictly required.' });
      return;
    }
    setProcessingId(item.id || item._id);
    setFeedback(null);
    try {
      await nurseService.cancelInstruction(item.id || item._id, reason.trim());
      setFeedback({
        type: 'success',
        text: `Doctor order for ${item.patientName} cancelled.`,
      });
      setActionModal(null);
      setActionNotes('');
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to cancel instruction.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Handle Create Care Task from Instruction
  const handleCreateCareTask = async (item) => {
    setProcessingId(item.id || item._id);
    setFeedback(null);
    try {
      const res = await nurseService.createCareTaskFromInstruction(item.id || item._id);
      setFeedback({
        type: 'success',
        text: `Care task created and linked to doctor order for ${item.patientName}.`,
      });
      setActionModal(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to create linked care task.',
      });
    } finally {
      setProcessingId(null);
    }
  };

  // Handle Create New Doctor Instruction
  const handleCreateOrderSubmit = async (e) => {
    e.preventDefault();
    if (!newOrder.instruction.trim()) {
      setFeedback({ type: 'error', text: 'Order directive text is required.' });
      return;
    }
    setSubmittingAction(true);
    setFeedback(null);
    try {
      await nurseService.createDoctorInstruction(newOrder);
      setFeedback({
        type: 'success',
        text: `New clinical order issued for ${newOrder.patientName}.`,
      });
      setNewOrder((prev) => ({
        ...prev,
        instruction: '',
        priority: 'Routine',
      }));
      setShowCreateModal(false);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to issue doctor order.',
      });
    } finally {
      setSubmittingAction(false);
    }
  };

  // Available unique wards
  const availableWards = useMemo(() => {
    const set = new Set();
    inpatients.forEach((p) => {
      if (p.ward) set.add(p.ward);
    });
    return Array.from(set);
  }, [inpatients]);

  // Metric counts derived from real authorized data
  const totalCount = instructions.length;
  const pendingCount = instructions.filter((i) => i.status === 'Active' || i.status === 'Pending Acknowledgement').length;
  const statCount = instructions.filter((i) => (i.priority === 'STAT' || i.priority === 'Urgent') && i.status !== 'Completed' && i.status !== 'Cancelled').length;
  const inProgressCount = instructions.filter((i) => i.status === 'In Progress' || i.status === 'Acknowledged').length;
  const completedCount = instructions.filter((i) => i.status === 'Completed').length;

  return (
    <div className="nurse-container" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* ── Page Header ── */}
      <div className="rec-header">
        <div className="rec-header-left">
          <div className="nurse-status-badge">
            <span>PHYSICIAN ORDERS MANAGEMENT</span>
          </div>
          <h1 className="rec-header-title">Doctor Instructions & Clinical Orders</h1>
          <p className="rec-header-subtitle">
            Review, acknowledge, track, and execute clinical orders issued by attending physicians with real-time floor verification.
          </p>
        </div>
        <div className="rec-header-actions" style={{ flexWrap: 'wrap', gap: '0.6rem' }}>
          <button
            onClick={() => setShowCreateModal(true)}
            className="rec-btn rec-btn--primary"
          >
            <Plus size={15} />
            <span>+ Issue Clinical Order</span>
          </button>
        </div>
      </div>

      {/* ── Feedback Alert ── */}
      {feedback && (
        <div
          className={`rec-alert ${feedback.type === 'error' ? 'rec-alert--error' : 'rec-alert--success'}`}
          style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}
        >
          {feedback.type === 'error' ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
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
          <AlertTriangle size={18} />
          <span style={{ flex: 1, fontSize: '0.85rem' }}>{error}</span>
          <button onClick={loadData} className="rec-btn rec-btn--sm rec-btn--secondary" style={{ marginLeft: '1rem' }}>
            Retry
          </button>
        </div>
      )}

      {/* ── 5 Metric KPI Summary Cards (Real Authorized Data) ── */}
      <div className="nurse-kpi-grid" style={{ marginBottom: '1.35rem' }}>
        {/* Total Orders */}
        <div
          className="nurse-kpi-card nurse-kpi-card--blue"
          onClick={() => { setStatusFilter(''); setPriorityFilter(''); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Total Orders</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#f0f9ff', color: '#0284c7' }}>
              <Stethoscope size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#0284c7' }}>
            {loading ? '...' : totalCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Active inpatient directory</span>
          </div>
        </div>

        {/* Pending Acknowledgement */}
        <div
          className="nurse-kpi-card nurse-kpi-card--amber"
          onClick={() => { setStatusFilter('Active'); setPriorityFilter(''); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Pending Ack</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#fffbeb', color: '#d97706' }}>
              <Clock size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#d97706' }}>
            {loading ? '...' : pendingCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Awaiting nurse verification</span>
          </div>
        </div>

        {/* STAT & Urgent */}
        <div
          className="nurse-kpi-card nurse-kpi-card--rose"
          onClick={() => { setPriorityFilter('STAT'); setStatusFilter(''); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">STAT / Urgent</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#fff1f2', color: '#e11d48' }}>
              <AlertTriangle size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#e11d48' }}>
            {loading ? '...' : statCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Immediate action required</span>
          </div>
        </div>

        {/* In Progress & Acknowledged */}
        <div
          className="nurse-kpi-card nurse-kpi-card--blue"
          onClick={() => { setStatusFilter('In Progress'); setPriorityFilter(''); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">In Progress</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#f0fdf4', color: '#0284c7' }}>
              <Play size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#0284c7' }}>
            {loading ? '...' : inProgressCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Execution underway</span>
          </div>
        </div>

        {/* Completed */}
        <div
          className="nurse-kpi-card nurse-kpi-card--emerald"
          onClick={() => { setStatusFilter('Completed'); setPriorityFilter(''); }}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Fulfilled</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#f0fdf4', color: '#16a34a' }}>
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#16a34a' }}>
            {loading ? '...' : completedCount}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Fully verified & closed</span>
          </div>
        </div>
      </div>

      {/* ── Multi-Field Filter & Search Toolbar ── */}
      <div
        className="nurse-card"
        style={{
          padding: '1rem 1.25rem',
          display: 'flex',
          gap: '0.75rem',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center', flex: '1 1 500px' }}>
          {/* Search Box */}
          <div style={{ flex: '1 1 220px', minWidth: '180px', position: 'relative' }}>
            <Search
              size={15}
              style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search orders by patient, UHID, doctor, directive..."
              className="rec-form-input"
              style={{ paddingLeft: '2.25rem', fontSize: '0.8125rem', height: '36px' }}
            />
          </div>

          {/* Status Dropdown */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.8125rem', height: '36px', width: 'auto' }}
          >
            <option value="">All Statuses</option>
            <option value="Active">Pending Acknowledgement</option>
            <option value="Acknowledged">Acknowledged</option>
            <option value="In Progress">In Progress</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          {/* Priority Dropdown */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.8125rem', height: '36px', width: 'auto' }}
          >
            <option value="">All Priorities</option>
            <option value="STAT">STAT Priority</option>
            <option value="Urgent">Urgent Priority</option>
            <option value="Routine">Routine Priority</option>
          </select>

          {/* Patient Dropdown */}
          <select
            value={patientFilter}
            onChange={(e) => setPatientFilter(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.8125rem', height: '36px', width: 'auto' }}
          >
            <option value="">All Patients</option>
            {inpatients.map((p) => (
              <option key={p.patientId} value={p.patientId}>
                {p.patientName || p.name} ({p.bed})
              </option>
            ))}
          </select>

          {/* Ward Dropdown */}
          {availableWards.length > 0 && (
            <select
              value={wardFilter}
              onChange={(e) => setWardFilter(e.target.value)}
              className="rec-form-select"
              style={{ fontSize: '0.8125rem', height: '36px', width: 'auto' }}
            >
              <option value="">All Wards</option>
              {availableWards.map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          )}

          {/* Clear Filters */}
          {(searchQuery || statusFilter || priorityFilter || patientFilter || wardFilter) && (
            <button
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('');
                setPriorityFilter('');
                setPatientFilter('');
                setWardFilter('');
              }}
              className="rec-btn rec-btn--sm rec-btn--secondary"
              style={{ fontSize: '0.78rem', height: '36px' }}
            >
              Clear
            </button>
          )}
        </div>

        <div style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>
          Showing {instructions.length} orders
        </div>
      </div>

      {/* ── Main Clinical Orders Table / Grid ── */}
      <div className="nurse-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            padding: '1rem 1.25rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#ffffff',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Stethoscope size={18} style={{ color: '#0284c7' }} />
            <h2 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
              Attending Physician Orders Directory
            </h2>
          </div>
          <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Chronological floor registry with nurse acknowledgement audit trail
          </span>
        </div>

        {loading ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94a3b8' }}>
            <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.75rem', display: 'block', color: '#0284c7' }} />
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading attending physician orders...</span>
          </div>
        ) : instructions.length === 0 ? (
          <div className="rec-empty-state" style={{ padding: '3.5rem 1.5rem', textAlign: 'center' }}>
            <Stethoscope size={42} style={{ color: '#94a3b8', margin: '0 auto 0.75rem', display: 'block' }} />
            <div className="rec-empty-state-title" style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.35rem' }}>
              No Clinical Orders Match Criteria
            </div>
            <p className="rec-empty-state-desc" style={{ fontSize: '0.85rem', color: '#64748b', maxWidth: '420px', margin: '0 auto 1.25rem' }}>
              All physician instructions under this selection have been processed or no matching orders were found.
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="rec-btn rec-btn--primary"
              style={{ margin: '0 auto' }}
            >
              <Plus size={15} />
              <span>Issue New Order</span>
            </button>
          </div>
        ) : (
          <div className="nurse-table-wrap">
            <table className="nurse-table">
              <thead>
                <tr>
                  <th style={{ width: '90px' }}>Priority</th>
                  <th style={{ minWidth: '160px' }}>Patient / Location</th>
                  <th style={{ minWidth: '280px' }}>Order Directive / Clinical Instruction</th>
                  <th style={{ minWidth: '130px' }}>Category</th>
                  <th style={{ minWidth: '160px' }}>Prescribing Physician</th>
                  <th style={{ minWidth: '100px' }}>Ordered</th>
                  <th style={{ minWidth: '110px' }}>Status</th>
                  <th style={{ textAlign: 'right', minWidth: '180px' }}>Clinical Actions</th>
                </tr>
              </thead>
              <tbody>
                {instructions.map((inst) => {
                  const isStat = inst.priority === 'STAT';
                  const isUrgent = inst.priority === 'Urgent';
                  const isPending = inst.status === 'Active' || inst.status === 'Pending Acknowledgement';
                  const isAck = inst.status === 'Acknowledged';
                  const isInProgress = inst.status === 'In Progress';
                  const isCompleted = inst.status === 'Completed';
                  const isCancelled = inst.status === 'Cancelled';

                  return (
                    <tr
                      key={inst.id || inst._id}
                      style={{
                        background:
                          isCancelled
                            ? '#f8fafc'
                            : isStat && !isCompleted
                            ? 'rgba(254, 242, 242, 0.65)'
                            : undefined,
                        opacity: isCancelled ? 0.75 : 1,
                      }}
                    >
                      {/* Priority */}
                      <td>
                        {isStat ? (
                          <span
                            className="nurse-badge nurse-badge--stat"
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.6rem',
                              fontWeight: 800,
                              background: '#fee2e2',
                              color: '#dc2626',
                              border: '1px solid #fecdd3',
                              boxShadow: isPending ? '0 0 0 2px rgba(239, 68, 68, 0.2)' : 'none',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <AlertTriangle size={11} />
                            STAT
                          </span>
                        ) : isUrgent ? (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.6rem',
                              fontWeight: 700,
                              background: '#fef3c7',
                              color: '#d97706',
                              border: '1px solid #fde68a',
                              borderRadius: '9999px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.25rem',
                            }}
                          >
                            <AlertTriangle size={11} />
                            Urgent
                          </span>
                        ) : (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.6rem',
                              fontWeight: 600,
                              background: '#f1f5f9',
                              color: '#475569',
                              borderRadius: '9999px',
                            }}
                          >
                            Routine
                          </span>
                        )}
                      </td>

                      {/* Patient & Location */}
                      <td>
                        <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.875rem' }}>
                          {inst.patientName}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#0284c7', fontWeight: 600, marginTop: '0.15rem' }}>
                          {inst.roomBed || 'Room Inpatient'}
                          {inst.patientId && <span style={{ color: '#94a3b8' }}> • {inst.patientId}</span>}
                        </div>
                        {inst.allergies && inst.allergies !== 'NKDA' && (
                          <div style={{ fontSize: '0.68rem', color: '#e11d48', fontWeight: 700, marginTop: '0.1rem' }}>
                            Allergy: {inst.allergies}
                          </div>
                        )}
                      </td>

                      {/* Order Directive Text */}
                      <td>
                        <div
                          style={{
                            fontSize: '0.84rem',
                            color: isCancelled ? '#64748b' : '#1e293b',
                            lineHeight: 1.45,
                            fontWeight: isStat && !isCompleted ? 600 : 500,
                            textDecoration: isCancelled ? 'line-through' : 'none',
                          }}
                        >
                          {inst.instruction}
                        </div>

                        {/* Additional status notes or care task link */}
                        <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                          {inst.linkedCareTask && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                color: '#0284c7',
                                background: '#f0f9ff',
                                border: '1px solid #bae6fd',
                                padding: '0.1rem 0.4rem',
                                borderRadius: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                              }}
                            >
                              <ClipboardList size={10} />
                              Linked Care Task
                            </span>
                          )}

                          {inst.executionNotes && (
                            <span style={{ fontSize: '0.7rem', color: '#64748b', fontStyle: 'italic' }}>
                              &ldquo;{inst.executionNotes.slice(0, 60)}{inst.executionNotes.length > 60 ? '...' : ''}&rdquo;
                            </span>
                          )}

                          {isCancelled && inst.cancellationReason && (
                            <span style={{ fontSize: '0.7rem', color: '#e11d48', fontWeight: 600 }}>
                              Cancelled: {inst.cancellationReason}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Category */}
                      <td>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            background: '#f1f5f9',
                            color: '#334155',
                            padding: '0.2rem 0.55rem',
                            borderRadius: '6px',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            border: '1px solid #e2e8f0',
                          }}
                        >
                          {inst.type || 'Clinical Order'}
                        </span>
                      </td>

                      {/* Prescribing Doctor */}
                      <td>
                        <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.8125rem' }}>
                          {inst.doctorName || inst.doctor || 'Attending Physician'}
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                          {inst.department || 'General Medicine'}
                        </div>
                      </td>

                      {/* Ordered Time */}
                      <td>
                        <div style={{ fontSize: '0.78rem', color: '#334155', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Clock size={12} style={{ color: '#64748b' }} />
                          {inst.timeOrdered || inst.formattedTime || 'Recent'}
                        </div>
                        {inst.formattedDate && (
                          <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                            {inst.formattedDate}
                          </div>
                        )}
                      </td>

                      {/* Status Badge */}
                      <td>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            padding: '0.2rem 0.6rem',
                            borderRadius: '9999px',
                            display: 'inline-block',
                            background:
                              isCompleted
                                ? '#f0fdf4'
                                : isInProgress
                                ? '#eff6ff'
                                : isAck
                                ? '#fefce8'
                                : isCancelled
                                ? '#f1f5f9'
                                : '#fffbeb',
                            color:
                              isCompleted
                                ? '#16a34a'
                                : isInProgress
                                ? '#0284c7'
                                : isAck
                                ? '#ca8a04'
                                : isCancelled
                                ? '#64748b'
                                : '#d97706',
                            border: `1px solid ${
                              isCompleted
                                ? '#bbf7d0'
                                : isInProgress
                                ? '#bfdbfe'
                                : isAck
                                ? '#fef08a'
                                : isCancelled
                                ? '#cbd5e1'
                                : '#fde68a'
                            }`,
                          }}
                        >
                          {isPending ? 'Pending Ack' : inst.status}
                        </span>

                        {inst.acknowledgedByName && !isCompleted && !isCancelled && (
                          <div style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '0.2rem' }}>
                            Ack: {inst.acknowledgedByName.split(',')[0]}
                          </div>
                        )}
                        {inst.completedByName && isCompleted && (
                          <div style={{ fontSize: '0.68rem', color: '#16a34a', marginTop: '0.2rem' }}>
                            ✓ {inst.completedByName.split(',')[0]}
                          </div>
                        )}
                      </td>

                      {/* Action Buttons */}
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                          {/* Acknowledge Action */}
                          {isPending && (
                            <button
                              onClick={() => setActionModal({ type: 'acknowledge', item: inst })}
                              disabled={processingId === (inst.id || inst._id)}
                              className="rec-btn rec-btn--primary rec-btn--sm"
                              style={{ fontSize: '0.72rem', padding: '0.25rem 0.65rem', height: '28px' }}
                              title="Acknowledge physician order"
                            >
                              {processingId === (inst.id || inst._id) ? <RefreshCw size={12} className="rec-spin" /> : <Check size={12} />}
                              <span>Acknowledge</span>
                            </button>
                          )}

                          {/* Start / In Progress Action */}
                          {isAck && (
                            <button
                              onClick={() => handleStart(inst)}
                              disabled={processingId === (inst.id || inst._id)}
                              className="rec-btn rec-btn--secondary rec-btn--sm"
                              style={{ fontSize: '0.72rem', padding: '0.25rem 0.65rem', height: '28px', color: '#0284c7', borderColor: '#0284c7' }}
                              title="Mark order execution underway"
                            >
                              {processingId === (inst.id || inst._id) ? <RefreshCw size={12} className="rec-spin" /> : <Play size={12} />}
                              <span>Start</span>
                            </button>
                          )}

                          {/* Complete Action */}
                          {(isAck || isInProgress) && (
                            <button
                              onClick={() => setActionModal({ type: 'complete', item: inst })}
                              disabled={processingId === (inst.id || inst._id)}
                              className="rec-btn rec-btn--success rec-btn--sm"
                              style={{ fontSize: '0.72rem', padding: '0.25rem 0.65rem', height: '28px' }}
                              title="Complete physician order"
                            >
                              {processingId === (inst.id || inst._id) ? <RefreshCw size={12} className="rec-spin" /> : <FileCheck size={12} />}
                              <span>Complete</span>
                            </button>
                          )}

                          {/* View Detail Drawer */}
                          <button
                            onClick={() => setSelectedInstruction(inst)}
                            className="rec-btn rec-btn--secondary rec-btn--sm"
                            style={{ fontSize: '0.72rem', padding: '0.25rem 0.55rem', height: '28px' }}
                            title="View order dossier & clinical links"
                          >
                            <span>Details</span>
                            <ChevronRight size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Detail Drawer / Modal ── */}
      {selectedInstruction && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.5)',
            zIndex: 1000,
            display: 'flex',
            justifyContent: 'flex-end',
          }}
          onClick={() => setSelectedInstruction(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '560px',
              height: '100%',
              background: '#ffffff',
              boxShadow: '-4px 0 25px rgba(0,0,0,0.15)',
              padding: '1.5rem',
              overflowY: 'auto',
              boxSizing: 'border-box',
              display: 'flex',
              flexDirection: 'column',
              gap: '1.25rem',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.55rem',
                      borderRadius: '9999px',
                      background: selectedInstruction.priority === 'STAT' ? '#fee2e2' : '#f1f5f9',
                      color: selectedInstruction.priority === 'STAT' ? '#dc2626' : '#0284c7',
                    }}
                  >
                    {selectedInstruction.priority} Priority
                  </span>
                  <span style={{ fontSize: '0.72rem', color: '#64748b' }}>
                    ID: {selectedInstruction.id || selectedInstruction._id}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', color: '#0f172a', fontWeight: 800 }}>
                  Doctor Clinical Order Dossier
                </h3>
              </div>
              <button
                onClick={() => setSelectedInstruction(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '0.25rem' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Inpatient Summary Card */}
            <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                Inpatient Clinical Context
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.825rem' }}>
                <div>
                  <span style={{ color: '#64748b' }}>Patient: </span>
                  <strong style={{ color: '#0f172a' }}>{selectedInstruction.patientName}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Bed / Room: </span>
                  <strong style={{ color: '#0284c7' }}>{selectedInstruction.roomBed || 'Ward Bed'}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>UHID: </span>
                  <strong>{selectedInstruction.patientId || 'Inpatient'}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Ward: </span>
                  <strong>{selectedInstruction.ward || 'Ward 3A - Medical'}</strong>
                </div>
                {selectedInstruction.diagnosis && (
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: '#64748b' }}>Diagnosis: </span>
                    <strong style={{ color: '#334155' }}>{selectedInstruction.diagnosis}</strong>
                  </div>
                )}
                {selectedInstruction.allergies && (
                  <div style={{ gridColumn: 'span 2' }}>
                    <span style={{ color: '#64748b' }}>Allergies: </span>
                    <strong style={{ color: selectedInstruction.allergies === 'NKDA' ? '#16a34a' : '#dc2626' }}>
                      {selectedInstruction.allergies}
                    </strong>
                  </div>
                )}
              </div>
            </div>

            {/* Directive Details */}
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
                Prescribed Order Directive
              </div>
              <div
                style={{
                  background: '#ffffff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '1rem',
                  fontSize: '0.9rem',
                  color: '#0f172a',
                  lineHeight: 1.5,
                  fontWeight: 500,
                }}
              >
                {selectedInstruction.instruction}
              </div>
            </div>

            {/* Prescribing Physician & Timestamps */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', fontSize: '0.8rem' }}>
              <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Prescribing Physician</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.15rem' }}>
                  {selectedInstruction.doctorName || 'Attending Physician'}
                </div>
                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>{selectedInstruction.department}</div>
              </div>

              <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>Time Ordered</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '0.15rem' }}>
                  {selectedInstruction.timeOrdered || selectedInstruction.formattedTime}
                </div>
                <div style={{ color: '#64748b', fontSize: '0.7rem' }}>{selectedInstruction.formattedDate || 'Today'}</div>
              </div>
            </div>

            {/* Timeline & Audit Trail */}
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                Clinical Lifecycle & Audit Trail
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.78rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                  <span>
                    Issued by <strong>{selectedInstruction.doctorName}</strong> at {selectedInstruction.timeOrdered || '08:00 AM'}
                  </span>
                </div>

                {selectedInstruction.acknowledgedByName ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CheckCircle2 size={15} style={{ color: '#16a34a' }} />
                    <span>
                      Acknowledged by <strong>{selectedInstruction.acknowledgedByName}</strong> at {selectedInstruction.acknowledgedAtFormatted || 'Recent'}
                    </span>
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#d97706' }}>
                    <Clock size={15} />
                    <span>Pending nurse acknowledgement</span>
                  </div>
                )}

                {selectedInstruction.inProgressByName && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Play size={15} style={{ color: '#0284c7' }} />
                    <span>
                      Execution started by <strong>{selectedInstruction.inProgressByName}</strong> at {selectedInstruction.inProgressAtFormatted}
                    </span>
                  </div>
                )}

                {selectedInstruction.completedByName && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#16a34a', fontWeight: 600 }}>
                    <CheckCircle2 size={15} />
                    <span>
                      Fulfilled by <strong>{selectedInstruction.completedByName}</strong> at {selectedInstruction.completedAtFormatted}
                    </span>
                  </div>
                )}

                {selectedInstruction.cancelledByName && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#dc2626' }}>
                    <Ban size={15} />
                    <span>
                      Cancelled by <strong>{selectedInstruction.cancelledByName}</strong>: {selectedInstruction.cancellationReason}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Connected Workflows */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginBottom: '0.65rem' }}>
                Connected Clinical Workflows
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                {/* Create Care Task */}
                <button
                  type="button"
                  onClick={() => handleCreateCareTask(selectedInstruction)}
                  disabled={processingId === selectedInstruction.id || selectedInstruction.status === 'Cancelled'}
                  className="rec-btn rec-btn--secondary"
                  style={{ fontSize: '0.78rem', justifyContent: 'center', height: '36px' }}
                >
                  <ClipboardList size={14} />
                  <span>{selectedInstruction.linkedCareTask ? 'Care Task Linked' : 'Create Care Task'}</span>
                </button>

                {/* Record Vitals */}
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInstruction(null);
                      onNavigateTab('vitals');
                    }}
                    className="rec-btn rec-btn--secondary"
                    style={{ fontSize: '0.78rem', justifyContent: 'center', height: '36px' }}
                  >
                    <Activity size={14} />
                    <span>Record Vitals</span>
                  </button>
                )}

                {/* Check eMAR */}
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInstruction(null);
                      onNavigateTab('medications');
                    }}
                    className="rec-btn rec-btn--secondary"
                    style={{ fontSize: '0.78rem', justifyContent: 'center', height: '36px' }}
                  >
                    <Pill size={14} />
                    <span>Check eMAR</span>
                  </button>
                )}

                {/* Log SOAP Note */}
                {onNavigateTab && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedInstruction(null);
                      onNavigateTab('notes');
                    }}
                    className="rec-btn rec-btn--secondary"
                    style={{ fontSize: '0.78rem', justifyContent: 'center', height: '36px' }}
                  >
                    <FileText size={14} />
                    <span>Log SOAP Note</span>
                  </button>
                )}
              </div>
            </div>

            {/* Direct Lifecycle Actions */}
            <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', display: 'flex', gap: '0.5rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
              {(selectedInstruction.status === 'Active' || selectedInstruction.status === 'Pending Acknowledgement') && (
                <button
                  type="button"
                  onClick={() => handleAcknowledge(selectedInstruction)}
                  disabled={processingId === selectedInstruction.id}
                  className="rec-btn rec-btn--primary"
                  style={{ fontSize: '0.8rem' }}
                >
                  <Check size={14} />
                  <span>Acknowledge Order</span>
                </button>
              )}

              {selectedInstruction.status === 'Acknowledged' && (
                <button
                  type="button"
                  onClick={() => handleStart(selectedInstruction)}
                  disabled={processingId === selectedInstruction.id}
                  className="rec-btn rec-btn--secondary"
                  style={{ fontSize: '0.8rem', color: '#0284c7', borderColor: '#0284c7' }}
                >
                  <Play size={14} />
                  <span>Start Execution</span>
                </button>
              )}

              {selectedInstruction.status !== 'Completed' && selectedInstruction.status !== 'Cancelled' && (
                <button
                  type="button"
                  onClick={() => setActionModal({ type: 'complete', item: selectedInstruction })}
                  disabled={processingId === selectedInstruction.id}
                  className="rec-btn rec-btn--success"
                  style={{ fontSize: '0.8rem' }}
                >
                  <FileCheck size={14} />
                  <span>Mark Completed</span>
                </button>
              )}

              {selectedInstruction.status !== 'Completed' && selectedInstruction.status !== 'Cancelled' && (
                <button
                  type="button"
                  onClick={() => setActionModal({ type: 'cancel', item: selectedInstruction })}
                  disabled={processingId === selectedInstruction.id}
                  className="rec-btn rec-btn--secondary"
                  style={{ fontSize: '0.8rem', color: '#dc2626', borderColor: '#fca5a5' }}
                >
                  <Ban size={14} />
                  <span>Cancel Order</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Action Confirmation / Notes Modal ── */}
      {actionModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setActionModal(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '480px',
              background: '#ffffff',
              borderRadius: '12px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
              padding: '1.5rem',
              boxSizing: 'border-box',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a', fontWeight: 800 }}>
                {actionModal.type === 'complete'
                  ? 'Complete Clinical Order'
                  : actionModal.type === 'cancel'
                  ? 'Cancel Doctor Order'
                  : 'Acknowledge Doctor Order'}
              </h3>
              <button
                onClick={() => setActionModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '1rem', lineHeight: 1.45 }}>
              Target: <strong>{actionModal.item.patientName}</strong> ({actionModal.item.roomBed})
              <br />
              Directive: <em>&ldquo;{actionModal.item.instruction}&rdquo;</em>
            </p>

            <div className="rec-form-group" style={{ marginBottom: '1.25rem' }}>
              <label className="rec-form-label" style={{ fontSize: '0.8rem' }}>
                {actionModal.type === 'cancel'
                  ? 'Clinical Cancellation Reason *'
                  : 'Nurse Execution Notes (Optional)'}
              </label>
              <textarea
                rows={3}
                required={actionModal.type === 'cancel'}
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                className="rec-form-input"
                placeholder={
                  actionModal.type === 'cancel'
                    ? 'e.g. Order superseded by Dr. Sarah Jenkins after bedside re-evaluation.'
                    : 'e.g. Blood drawn from left antecubital fossa and dispatched to central laboratory.'
                }
                style={{ fontSize: '0.825rem', resize: 'vertical' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={() => setActionModal(null)}
                className="rec-btn rec-btn--secondary"
                style={{ fontSize: '0.8125rem' }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  if (actionModal.type === 'complete') handleComplete(actionModal.item, actionNotes);
                  else if (actionModal.type === 'cancel') handleCancel(actionModal.item, actionNotes);
                  else if (actionModal.type === 'acknowledge') handleAcknowledge(actionModal.item, actionNotes);
                }}
                disabled={actionModal.type === 'cancel' && !actionNotes.trim()}
                className={`rec-btn ${actionModal.type === 'cancel' ? 'rec-btn--danger' : 'rec-btn--primary'}`}
                style={{ fontSize: '0.8125rem' }}
              >
                Confirm & Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Issue New Clinical Order Modal ── */}
      {showCreateModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            zIndex: 1100,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={handleCreateOrderSubmit}
            style={{
              width: '100%',
              maxWidth: '520px',
              background: '#ffffff',
              borderRadius: '12px',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.15)',
              padding: '1.5rem',
              boxSizing: 'border-box',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.15rem' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', color: '#0f172a', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Stethoscope size={18} style={{ color: '#0284c7' }} />
                <span>Issue Attending Physician Order</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {/* Target Inpatient */}
              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Target Inpatient *</label>
                <select
                  value={newOrder.patientId}
                  onChange={(e) => {
                    const p = inpatients.find((item) => item.patientId === e.target.value);
                    if (p) {
                      setNewOrder((prev) => ({
                        ...prev,
                        patientId: p.patientId,
                        patientName: p.patientName || p.name,
                        roomBed: `${p.bed} (${p.room})`,
                        ward: p.ward || 'Ward 3A - Medical',
                      }));
                    }
                  }}
                  className="rec-form-select"
                  style={{ fontSize: '0.8125rem' }}
                  required
                >
                  {inpatients.map((p) => (
                    <option key={p.patientId} value={p.patientId}>
                      {p.patientName || p.name} — {p.bed} ({p.room})
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority & Category */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Priority Urgency *</label>
                  <select
                    value={newOrder.priority}
                    onChange={(e) => setNewOrder({ ...newOrder, priority: e.target.value })}
                    className="rec-form-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="Routine">Routine Order</option>
                    <option value="Urgent">Urgent Priority</option>
                    <option value="STAT">STAT (Immediate High Alert)</option>
                  </select>
                </div>

                <div className="rec-form-group" style={{ margin: 0 }}>
                  <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Order Category *</label>
                  <select
                    value={newOrder.type}
                    onChange={(e) => setNewOrder({ ...newOrder, type: e.target.value })}
                    className="rec-form-select"
                    style={{ fontSize: '0.8125rem' }}
                  >
                    <option value="Diagnostic / Neuro">Diagnostic & Neuro Check</option>
                    <option value="Labs & Orders">Laboratory Requisition</option>
                    <option value="Medication / IV">Medication & IV Directives</option>
                    <option value="Diet & Ambulation">Diet & Mobility Rounds</option>
                    <option value="Wound Care">Wound Dressing & Drain</option>
                    <option value="Nursing Observation">Special Nursing Observation</option>
                  </select>
                </div>
              </div>

              {/* Order Directive Text */}
              <div className="rec-form-group" style={{ margin: 0 }}>
                <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>
                  Clinical Directive & Nursing Instructions *
                </label>
                <textarea
                  rows={4}
                  required
                  value={newOrder.instruction}
                  onChange={(e) => setNewOrder({ ...newOrder, instruction: e.target.value })}
                  className="rec-form-input"
                  placeholder="e.g. Check vital signs every 2 hours. If systolic BP exceeds 160 mmHg, administer ordered PRN dose and contact attending..."
                  style={{ fontSize: '0.825rem', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.65rem', marginTop: '0.5rem' }}>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rec-btn rec-btn--secondary"
                  style={{ fontSize: '0.8125rem' }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingAction}
                  className="rec-btn rec-btn--primary"
                  style={{ fontSize: '0.8125rem' }}
                >
                  {submittingAction ? <RefreshCw size={14} className="rec-spin" /> : <Plus size={14} />}
                  <span>{submittingAction ? 'Persisting Order...' : 'Issue Physician Order'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
