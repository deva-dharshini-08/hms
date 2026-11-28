/**
 * Nurse Care Tasks Tab (Nursing Shift Checklist & Task Management)
 * 
 * Shift nursing tasks and patient care workflow:
 * - Real MongoDB persistence via /api/v1/nurse/tasks (NO client mock pushing!)
 * - Interactive checklist toggles with automatic RN timestamp & AuditLog
 * - Multi-field search (Task description, patient name, room, ward)
 * - Filtering by status (All, Pending, Completed), category, priority, ward
 * - Interactive "+ Add Care Task" form with backend validation
 * - Responsive viewports: 390px, 768px, 1024px, 1440px
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  CheckCircle2,
  Clock,
  Plus,
  RefreshCw,
  AlertCircle,
  Search,
  Filter,
  Check,
  ChevronDown,
  X,
  User,
} from 'lucide-react';
import { nurseService } from '../../../services/nurse.service';

export default function NurseCareTasksTab({
  externalAddTaskOpen = false,
  onToggleAddTaskForm,
  onTasksUpdated,
}) {
  const [tasks, setTasks] = useState([]);
  const [inpatients, setInpatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [filterStatus, setFilterStatus] = useState('all'); // all | pending | completed
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [wardFilter, setWardFilter] = useState('');

  // Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [newTask, setNewTask] = useState({
    patientId: '',
    patientName: '',
    roomBed: '',
    ward: 'Ward 3A - Medical',
    task: '',
    dueTime: '10:00 AM',
    category: 'Assessment',
    priority: 'Medium',
  });

  // Sync external open trigger
  useEffect(() => {
    if (externalAddTaskOpen !== undefined) {
      setShowAddForm(externalAddTaskOpen);
    }
  }, [externalAddTaskOpen]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [resTasks, resInpatients] = await Promise.all([
        nurseService.getCareTasks({
          completed: filterStatus === 'all' ? undefined : filterStatus === 'completed',
          category: categoryFilter || undefined,
          priority: priorityFilter || undefined,
          search: searchQuery.trim() || undefined,
        }),
        nurseService.getInpatients(),
      ]);

      const fetchedTasks = resTasks.data || [];
      const fetchedInpatients = resInpatients.data || [];

      setTasks(fetchedTasks);
      setInpatients(fetchedInpatients);

      if (fetchedInpatients.length > 0 && !newTask.patientId) {
        const first = fetchedInpatients[0];
        setNewTask((prev) => ({
          ...prev,
          patientId: first.patientId,
          patientName: first.patientName || first.name,
          roomBed: `${first.bed} (${first.room})`,
          ward: first.ward || 'Ward 3A - Medical',
        }));
      }
    } catch (err) {
      console.error('Failed to load care tasks:', err);
      setError(err.message || 'Unable to load shift care tasks.');
    } finally {
      setLoading(false);
    }
  }, [filterStatus, categoryFilter, priorityFilter, searchQuery, newTask.patientId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle toggling task completion state
  const handleToggle = async (taskId) => {
    try {
      // Optimistic update
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id === taskId || t._id === taskId) {
            return {
              ...t,
              completed: !t.completed,
              completedByName: !t.completed ? 'You (RN)' : '',
            };
          }
          return t;
        })
      );

      const res = await nurseService.toggleCareTask(taskId);
      if (res.success && onTasksUpdated) {
        onTasksUpdated();
      }
    } catch (err) {
      console.error('Failed to toggle care task:', err);
      setFeedback({
        type: 'error',
        text: 'Failed to update task status. Please retry.',
      });
      loadData();
    }
  };

  // Handle patient select in add task form
  const handlePatientSelectChange = (pId) => {
    if (pId === 'WARD_GENERAL') {
      setNewTask((prev) => ({
        ...prev,
        patientId: '',
        patientName: 'Ward 3A General Floor Duty',
        roomBed: 'Ward Common',
        ward: 'Ward 3A - Medical',
      }));
      return;
    }

    const p = inpatients.find((item) => item.patientId === pId);
    if (p) {
      setNewTask((prev) => ({
        ...prev,
        patientId: p.patientId,
        patientName: p.patientName || p.name,
        roomBed: `${p.bed} (${p.room})`,
        ward: p.ward || 'Ward 3A - Medical',
      }));
    }
  };

  // Submit new Care Task (REAL backend persistence)
  const handleAddTask = async (e) => {
    e.preventDefault();
    if (!newTask.task.trim()) {
      setFeedback({ type: 'error', text: 'Task description is required.' });
      return;
    }

    setSubmitting(true);
    setFeedback(null);

    try {
      await nurseService.createCareTask({
        patientId: newTask.patientId,
        patientName: newTask.patientName || 'Ward General',
        roomBed: newTask.roomBed || '',
        ward: newTask.ward || 'Ward 3A - Medical',
        task: newTask.task.trim(),
        dueTime: newTask.dueTime || '10:00 AM',
        category: newTask.category || 'General',
        priority: newTask.priority || 'Medium',
      });

      setFeedback({
        type: 'success',
        text: `New care task added for ${newTask.patientName}.`,
      });

      setNewTask((prev) => ({
        ...prev,
        task: '',
        dueTime: '11:00 AM',
        category: 'Assessment',
        priority: 'Medium',
      }));

      setShowAddForm(false);
      if (onToggleAddTaskForm) onToggleAddTaskForm(false);

      await loadData();
      if (onTasksUpdated) onTasksUpdated();
    } catch (err) {
      console.error('Failed to create care task:', err);
      setFeedback({
        type: 'error',
        text: err.response?.data?.message || err.message || 'Failed to create care task.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Filter tasks locally by ward if selected
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (wardFilter && wardFilter !== 'all') {
        if (t.ward && !t.ward.toLowerCase().includes(wardFilter.toLowerCase())) {
          return false;
        }
      }
      return true;
    });
  }, [tasks, wardFilter]);

  const completedCount = tasks.filter((t) => t.completed).length;
  const pendingCount = tasks.length - completedCount;
  const progressPercent = tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0;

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

      {/* ── Filter Toolbar ── */}
      <div
        className="nurse-card"
        style={{
          padding: '1rem 1.25rem',
          display: 'flex',
          gap: '0.85rem',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '1.25rem',
          boxSizing: 'border-box',
        }}
      >
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', marginRight: '0.25rem' }}>
            Status:
          </span>
          <button
            onClick={() => setFilterStatus('all')}
            className={`rec-btn rec-btn--sm ${filterStatus === 'all' ? 'rec-btn--primary' : 'rec-btn--secondary'}`}
            style={{ fontSize: '0.78rem' }}
          >
            All ({tasks.length})
          </button>
          <button
            onClick={() => setFilterStatus('pending')}
            className={`rec-btn rec-btn--sm ${filterStatus === 'pending' ? 'rec-btn--primary' : 'rec-btn--secondary'}`}
            style={{ fontSize: '0.78rem' }}
          >
            Pending ({pendingCount})
          </button>
          <button
            onClick={() => setFilterStatus('completed')}
            className={`rec-btn rec-btn--sm ${filterStatus === 'completed' ? 'rec-btn--primary' : 'rec-btn--secondary'}`}
            style={{ fontSize: '0.78rem' }}
          >
            Completed ({completedCount})
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center', flex: '1 1 auto', justifyContent: 'flex-end' }}>
          {/* Search Box */}
          <div style={{ minWidth: '180px', maxWidth: '280px', position: 'relative' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: '0.7rem', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search tasks..."
              className="rec-form-input"
              style={{ paddingLeft: '2.1rem', fontSize: '0.8125rem', height: '34px' }}
            />
          </div>

          {/* Category Dropdown */}
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.8125rem', height: '34px', width: 'auto' }}
          >
            <option value="">All Categories</option>
            <option value="Assessment">Assessment</option>
            <option value="Medication">Medication</option>
            <option value="Mobility">Mobility</option>
            <option value="I/O Fluid">I/O Fluid</option>
            <option value="IV Therapy">IV Therapy</option>
            <option value="Safety">Safety</option>
            <option value="General">General</option>
          </select>

          {/* Priority Dropdown */}
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="rec-form-select"
            style={{ fontSize: '0.8125rem', height: '34px', width: 'auto' }}
          >
            <option value="">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Medium">Medium</option>
            <option value="Low">Low</option>
          </select>

          <button
            onClick={() => {
              setShowAddForm(!showAddForm);
              if (onToggleAddTaskForm) onToggleAddTaskForm(!showAddForm);
            }}
            className="rec-btn rec-btn--sm rec-btn--primary"
            style={{ height: '34px', gap: '0.35rem' }}
          >
            <Plus size={14} />
            <span>{showAddForm ? 'Close Form' : '+ New Task'}</span>
          </button>
        </div>
      </div>

      {/* ── Collapsible Add Task Form (Full Real Persistence) ── */}
      {showAddForm && (
        <form
          onSubmit={handleAddTask}
          className="nurse-card"
          style={{
            marginBottom: '1.35rem',
            background: '#ffffff',
            border: '1px solid #0284c7',
            boxShadow: '0 4px 15px -1px rgba(2, 132, 199, 0.08)',
            padding: '1.25rem',
            borderRadius: '10px',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ margin: 0, fontSize: '1rem', color: '#0f172a', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <Plus size={17} style={{ color: '#0284c7' }} />
              <span>Create New Shift Care Task</span>
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                if (onToggleAddTaskForm) onToggleAddTaskForm(false);
              }}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
            >
              <X size={18} />
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '0.85rem',
              marginBottom: '0.85rem',
            }}
          >
            {/* Target Patient / Bed */}
            <div className="rec-form-group" style={{ margin: 0 }}>
              <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Target Patient / Bed *</label>
              <select
                value={newTask.patientId || 'WARD_GENERAL'}
                onChange={(e) => handlePatientSelectChange(e.target.value)}
                className="rec-form-select"
                style={{ fontSize: '0.8125rem' }}
              >
                {inpatients.map((p) => {
                  const pName = p.patientName || p.name || 'Patient';
                  return (
                    <option key={p.patientId} value={p.patientId}>
                      {pName} ({p.bed} • {p.room})
                    </option>
                  );
                })}
                <option value="WARD_GENERAL">Ward 3A General Floor Duty</option>
              </select>
            </div>

            {/* Category */}
            <div className="rec-form-group" style={{ margin: 0 }}>
              <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Task Category *</label>
              <select
                value={newTask.category}
                onChange={(e) => setNewTask({ ...newTask, category: e.target.value })}
                className="rec-form-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="Assessment">Clinical Assessment</option>
                <option value="Medication">Medication & IV</option>
                <option value="Mobility">Mobility & Ambulation</option>
                <option value="I/O Fluid">Fluid Intake / Output</option>
                <option value="IV Therapy">IV Therapy & Line Care</option>
                <option value="Safety">Safety & Fall Prevention</option>
                <option value="General">General Nursing Care</option>
              </select>
            </div>

            {/* Scheduled Due Time */}
            <div className="rec-form-group" style={{ margin: 0 }}>
              <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Scheduled Due Time *</label>
              <input
                type="text"
                required
                value={newTask.dueTime}
                onChange={(e) => setNewTask({ ...newTask, dueTime: e.target.value })}
                className="rec-form-input"
                placeholder="e.g. 10:30 AM"
                style={{ fontSize: '0.8125rem' }}
              />
            </div>

            {/* Priority */}
            <div className="rec-form-group" style={{ margin: 0 }}>
              <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Priority *</label>
              <select
                value={newTask.priority}
                onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                className="rec-form-select"
                style={{ fontSize: '0.8125rem' }}
              >
                <option value="Critical">Critical Priority</option>
                <option value="High">High Priority</option>
                <option value="Medium">Medium Priority</option>
                <option value="Low">Low Priority</option>
              </select>
            </div>
          </div>

          {/* Task Description */}
          <div className="rec-form-group" style={{ marginBottom: '1rem' }}>
            <label className="rec-form-label" style={{ fontSize: '0.78rem' }}>Task Description & Clinical Protocol *</label>
            <input
              type="text"
              required
              value={newTask.task}
              onChange={(e) => setNewTask({ ...newTask, task: e.target.value })}
              className="rec-form-input"
              placeholder="e.g. Flush peripheral venous catheter with 5 mL sterile saline and inspect cannula insertion site..."
              style={{ fontSize: '0.825rem' }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                if (onToggleAddTaskForm) onToggleAddTaskForm(false);
              }}
              className="rec-btn rec-btn--secondary"
              style={{ fontSize: '0.8125rem' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rec-btn rec-btn--primary"
              style={{ fontSize: '0.8125rem' }}
            >
              {submitting ? <RefreshCw size={14} className="rec-spin" /> : <Plus size={14} />}
              <span>{submitting ? 'Saving to Database...' : 'Save & Assign Task'}</span>
            </button>
          </div>
        </form>
      )}

      {/* ── Multi-Column Task Cards Grid ── */}
      {loading ? (
        <div className="nurse-card" style={{ padding: '3rem', textAlign: 'center', color: '#94a3b8' }}>
          <RefreshCw size={26} className="rec-spin" style={{ margin: '0 auto 0.75rem', display: 'block', color: '#0284c7' }} />
          <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>Loading care tasks checklist...</span>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="nurse-card rec-empty-state" style={{ padding: '3rem 1.5rem', textAlign: 'center' }}>
          <CheckCircle2 size={42} style={{ color: '#94a3b8', margin: '0 auto 0.75rem', display: 'block' }} />
          <div className="rec-empty-state-title" style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.4rem' }}>
            No Care Tasks Found
          </div>
          <p className="rec-empty-state-desc" style={{ fontSize: '0.85rem', color: '#64748b', maxWidth: '400px', margin: '0 auto 1.25rem' }}>
            All shift care items have either been fulfilled or no tasks match your filter criteria.
          </p>
          <button
            onClick={() => setShowAddForm(true)}
            className="rec-btn rec-btn--primary"
            style={{ margin: '0 auto' }}
          >
            <Plus size={15} />
            <span>Add New Care Task</span>
          </button>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
            gap: '1rem',
            width: '100%',
            boxSizing: 'border-box',
          }}
        >
          {filteredTasks.map((t) => {
            const isCompleted = t.completed;
            const priorityColor =
              t.priority === 'Critical' || t.priority === 'High'
                ? '#dc2626'
                : t.priority === 'Medium'
                ? '#d97706'
                : '#0284c7';

            return (
              <div
                key={t.id || t._id}
                onClick={() => handleToggle(t.id || t._id)}
                className="nurse-card"
                style={{
                  margin: 0,
                  padding: '1.15rem 1.25rem',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  cursor: 'pointer',
                  borderLeft: `4px solid ${isCompleted ? '#94a3b8' : priorityColor}`,
                  background: isCompleted ? '#f8fafc' : '#ffffff',
                  boxShadow: isCompleted ? 'none' : '0 1px 3px rgba(0,0,0,0.05)',
                  borderTop: '1px solid #e2e8f0',
                  borderRight: '1px solid #e2e8f0',
                  borderBottom: '1px solid #e2e8f0',
                  borderRadius: '8px',
                  transition: 'all 0.15s ease',
                  boxSizing: 'border-box',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.8rem', flex: 1, minWidth: 0, marginRight: '0.75rem' }}>
                  <input
                    type="checkbox"
                    checked={isCompleted}
                    onChange={() => {}} // Click handled by parent card
                    style={{
                      width: '18px',
                      height: '18px',
                      cursor: 'pointer',
                      accentColor: '#0284c7',
                      marginTop: '0.2rem',
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '0.925rem',
                        fontWeight: 700,
                        color: isCompleted ? '#94a3b8' : '#0f172a',
                        textDecoration: isCompleted ? 'line-through' : 'none',
                        lineHeight: 1.35,
                      }}
                    >
                      {t.task}
                    </div>

                    <div style={{ fontSize: '0.78rem', color: '#64748b', marginTop: '0.35rem' }}>
                      Target: <strong style={{ color: '#334155' }}>{t.patientName}</strong>
                      {t.roomBed && <span> • {t.roomBed}</span>}
                    </div>

                    <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center', marginTop: '0.35rem', flexWrap: 'wrap' }}>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '0.1rem 0.45rem',
                          borderRadius: '4px',
                          background: '#f1f5f9',
                          color: '#475569',
                        }}
                      >
                        {t.category}
                      </span>
                      {t.ward && (
                        <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                          • {t.ward}
                        </span>
                      )}
                    </div>

                    {isCompleted && (
                      <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 600, marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Check size={12} />
                        <span>Completed by {t.completedByName || 'Deva Chitturi, RN'}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <span
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: isCompleted ? '#94a3b8' : '#d97706',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.25rem',
                    }}
                  >
                    <Clock size={12} />
                    Due {t.dueTime}
                  </span>
                  <div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.5rem',
                        borderRadius: '9999px',
                        textTransform: 'uppercase',
                        background:
                          t.priority === 'Critical' || t.priority === 'High'
                            ? '#fee2e2'
                            : t.priority === 'Medium'
                            ? '#fef3c7'
                            : '#f1f5f9',
                        color:
                          t.priority === 'Critical' || t.priority === 'High'
                            ? '#dc2626'
                            : t.priority === 'Medium'
                            ? '#d97706'
                            : '#475569',
                        display: 'inline-block',
                        marginTop: '0.35rem',
                      }}
                    >
                      {t.priority}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
