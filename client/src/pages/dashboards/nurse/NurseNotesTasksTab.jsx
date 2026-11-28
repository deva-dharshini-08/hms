/**
 * Nurse Notes & Care Tasks (Master Unified Page)
 * 
 * Fully aligned with official HMS Feature Specification v1.1:
 * - Unified Header: "Nursing Notes & Care Tasks" with "+ Add Nursing Note" and "+ Add Care Task" actions
 * - Real Metric Summary Cards: Notes Today, Pending Tasks, Routine/In-Progress, Completed
 * - Sub-Navigation: SOAP Nursing Progress Notes and Shift Care Tasks Checklist
 * - Responsive viewports: 390px, 768px, 1024px, 1440px, 1920px
 */

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  FileText,
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  AlertCircle,
  TrendingUp,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';
import NurseNotesTab from './NurseNotesTab';
import NurseCareTasksTab from './NurseCareTasksTab';

export default function NurseNotesTasksTab({ initialSubTab = 'notes' }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const urlTab = searchParams.get('subtab') || searchParams.get('tab') || initialSubTab;
  const [subTab, setSubTab] = useState(urlTab === 'tasks' ? 'tasks' : 'notes');

  const [metrics, setMetrics] = useState({
    notesToday: 0,
    totalNotes: 0,
    pendingTasks: 0,
    inProgressTasks: 0,
    completedTasks: 0,
    totalTasks: 0,
    completionRate: 0,
  });
  const [loadingMetrics, setLoadingMetrics] = useState(true);
  const [addNoteModalOpen, setAddNoteModalOpen] = useState(false);
  const [addTaskFormOpen, setAddTaskFormOpen] = useState(false);

  const loadMetrics = useCallback(async () => {
    try {
      setLoadingMetrics(true);
      const [notesRes, tasksRes] = await Promise.all([
        nurseService.getNotes(),
        nurseService.getCareTasks(),
      ]);

      const notes = notesRes.data || [];
      const tasks = tasksRes.data || [];

      const todayStr = new Date().toDateString();
      const notesToday = notes.filter((n) => {
        if (!n.createdAt) return false;
        return new Date(n.createdAt).toDateString() === todayStr;
      }).length;

      const completed = tasks.filter((t) => t.completed).length;
      const pending = tasks.filter((t) => !t.completed).length;
      const inProgress = tasks.filter((t) => !t.completed && (t.priority === 'High' || t.priority === 'Critical')).length;
      const rate = tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0;

      setMetrics({
        notesToday: notesToday || notes.length,
        totalNotes: notes.length,
        pendingTasks: pending,
        inProgressTasks: inProgress,
        completedTasks: completed,
        totalTasks: tasks.length,
        completionRate: rate,
      });
    } catch (err) {
      console.error('Failed to load summary metrics:', err);
    } finally {
      setLoadingMetrics(false);
    }
  }, []);

  useEffect(() => {
    loadMetrics();
  }, [loadMetrics]);

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab === 'tasks' ? 'tasks' : 'notes');
    }
  }, [initialSubTab]);

  const handleTabChange = (newTab) => {
    setSubTab(newTab);
    setSearchParams((prev) => {
      const p = new URLSearchParams(prev);
      p.set('tab', newTab);
      return p;
    });
  };

  const handleOpenAddNote = () => {
    setSubTab('notes');
    setAddNoteModalOpen(true);
  };

  const handleOpenAddTask = () => {
    setSubTab('tasks');
    setAddTaskFormOpen((prev) => !prev);
  };

  return (
    <div className="nurse-container" style={{ width: '100%', boxSizing: 'border-box' }}>
      {/* ── Page Header ── */}
      <div className="rec-header">
        <div className="rec-header-left">
          <div className="nurse-status-badge">
            <span>CLINICAL DOCUMENTATION & SHIFT WORKFLOW</span>
          </div>
          <h1 className="rec-header-title">Nursing Notes & Care Tasks</h1>
          <p className="rec-header-subtitle">
            Document patient clinical care with standardized SOAP progress notes, track shift duties, and manage assigned patient-care activities.
          </p>
        </div>
        <div className="rec-header-actions" style={{ flexWrap: 'wrap', gap: '0.6rem' }}>
          <button
            onClick={handleOpenAddNote}
            className="rec-btn rec-btn--secondary"
            style={{ borderColor: '#0284c7', color: '#0284c7', fontWeight: 600 }}
          >
            <FileText size={15} />
            <span>+ Add Nursing Note</span>
          </button>

          <button
            onClick={handleOpenAddTask}
            className="rec-btn rec-btn--primary"
          >
            <Plus size={15} />
            <span>+ Add Care Task</span>
          </button>
        </div>
      </div>

      {/* ── Summary Cards (Official Specification v1.1) ── */}
      <div className="nurse-kpi-grid" style={{ marginBottom: '1.35rem' }}>
        {/* Notes Recorded Today */}
        <div
          className="nurse-kpi-card nurse-kpi-card--blue"
          onClick={() => handleTabChange('notes')}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Notes Today</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#f0f9ff', color: '#0284c7' }}>
              <FileText size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#0284c7' }}>
            {loadingMetrics ? '...' : metrics.notesToday}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              {metrics.totalNotes} total notes logged
            </span>
          </div>
        </div>

        {/* Pending Care Tasks */}
        <div
          className="nurse-kpi-card nurse-kpi-card--amber"
          onClick={() => handleTabChange('tasks')}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Pending Tasks</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#fffbeb', color: '#d97706' }}>
              <Clock size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#d97706' }}>
            {loadingMetrics ? '...' : metrics.pendingTasks}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              Active patient shift checklist
            </span>
          </div>
        </div>

        {/* In-Progress / Urgent Tasks */}
        <div
          className="nurse-kpi-card nurse-kpi-card--rose"
          onClick={() => handleTabChange('tasks')}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Priority Tasks</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#fff1f2', color: '#e11d48' }}>
              <AlertCircle size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#e11d48' }}>
            {loadingMetrics ? '...' : metrics.inProgressTasks}
          </div>
          <div className="nurse-kpi-footer">
            <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
              High & critical acuity duties
            </span>
          </div>
        </div>

        {/* Completed Tasks & Completion Rate */}
        <div
          className="nurse-kpi-card nurse-kpi-card--emerald"
          onClick={() => handleTabChange('tasks')}
          style={{ cursor: 'pointer' }}
        >
          <div className="nurse-kpi-top">
            <div className="nurse-kpi-label">Completed Tasks</div>
            <div className="nurse-kpi-icon-wrap" style={{ background: '#f0fdf4', color: '#16a34a' }}>
              <CheckCircle2 size={20} />
            </div>
          </div>
          <div className="nurse-kpi-val" style={{ color: '#16a34a' }}>
            {loadingMetrics ? '...' : metrics.completedTasks}
          </div>
          <div className="nurse-kpi-footer" style={{ width: '100%', flexDirection: 'column', alignItems: 'stretch', gap: '0.35rem' }}>
            <div style={{ width: '100%', height: '5px', background: '#e2e8f0', borderRadius: '9999px', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${metrics.completionRate}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #10b981 0%, #0284c7 100%)',
                }}
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748b' }}>
              <span>Shift fulfillment</span>
              <span style={{ fontWeight: 700, color: '#16a34a' }}>{metrics.completionRate}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── Sub-Navigation Switcher ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          borderBottom: '2px solid #e2e8f0',
          paddingBottom: '2px',
          marginBottom: '1.25rem',
          background: '#ffffff',
          padding: '0.65rem 1rem',
          borderRadius: '10px 10px 0 0',
          boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
        }}
      >
        <button
          type="button"
          onClick={() => handleTabChange('notes')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.6rem 1.15rem',
            fontSize: '0.875rem',
            fontWeight: subTab === 'notes' ? 700 : 500,
            color: subTab === 'notes' ? '#0284c7' : '#64748b',
            background: subTab === 'notes' ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
            border: 'none',
            borderBottom: subTab === 'notes' ? '2px solid #0284c7' : '2px solid transparent',
            borderRadius: '6px 6px 0 0',
            cursor: 'pointer',
            transition: 'all 0.15s ease-in-out',
          }}
        >
          <FileText size={17} />
          <span>SOAP Nursing Progress Notes</span>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '0.1rem 0.45rem',
              borderRadius: '9999px',
              background: subTab === 'notes' ? '#0284c7' : '#e2e8f0',
              color: subTab === 'notes' ? '#ffffff' : '#475569',
            }}
          >
            {metrics.totalNotes}
          </span>
        </button>

        <button
          type="button"
          onClick={() => handleTabChange('tasks')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.6rem 1.15rem',
            fontSize: '0.875rem',
            fontWeight: subTab === 'tasks' ? 700 : 500,
            color: subTab === 'tasks' ? '#0284c7' : '#64748b',
            background: subTab === 'tasks' ? 'rgba(2, 132, 199, 0.08)' : 'transparent',
            border: 'none',
            borderBottom: subTab === 'tasks' ? '2px solid #0284c7' : '2px solid transparent',
            borderRadius: '6px 6px 0 0',
            cursor: 'pointer',
            transition: 'all 0.15s ease-in-out',
          }}
        >
          <CheckCircle2 size={17} />
          <span>Shift Care Tasks Checklist</span>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '0.1rem 0.45rem',
              borderRadius: '9999px',
              background: subTab === 'tasks' ? '#0284c7' : '#e2e8f0',
              color: subTab === 'tasks' ? '#ffffff' : '#475569',
            }}
          >
            {metrics.pendingTasks} pending
          </span>
        </button>
      </div>

      {/* ── Active Module Sub-View ── */}
      {subTab === 'tasks' ? (
        <NurseCareTasksTab
          externalAddTaskOpen={addTaskFormOpen}
          onToggleAddTaskForm={setAddTaskFormOpen}
          onTasksUpdated={loadMetrics}
        />
      ) : (
        <NurseNotesTab
          externalModalOpen={addNoteModalOpen}
          onCloseExternalModal={() => setAddNoteModalOpen(false)}
          onNotesUpdated={loadMetrics}
        />
      )}
    </div>
  );
}
