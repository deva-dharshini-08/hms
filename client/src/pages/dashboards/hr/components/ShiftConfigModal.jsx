/**
 * Shift Configuration Modal
 * 
 * Create and edit hospital shift definitions with timing validation,
 * break durations, grace periods, category auto-derivation, and staffing quotas.
 */

import { useState, useEffect } from 'react';
import { Clock, X, AlertCircle, Layers, CheckCircle2, Users } from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function ShiftConfigModal({
  isOpen,
  onClose,
  editingShift = null,
  allEmployees = [],
  onSuccess,
}) {
  const [form, setForm] = useState({
    name: '',
    code: '',
    department: 'Nursing Services',
    hospitalBranch: 'MAIN-01',
    category: 'morning',
    startTime: '08:00 AM',
    endTime: '04:00 PM',
    gracePeriodMinutes: 15,
    breakDurationMinutes: 30,
    expectedHours: 8,
    requiredStaffCount: 5,
    assignedEmployees: [],
    color: '#0891b2',
    description: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (editingShift) {
      setForm({
        name: editingShift.name || '',
        code: editingShift.code || '',
        department: editingShift.department || 'Nursing Services',
        hospitalBranch: editingShift.hospitalBranch || 'MAIN-01',
        category: editingShift.category || 'morning',
        startTime: editingShift.startTime || '08:00 AM',
        endTime: editingShift.endTime || '04:00 PM',
        gracePeriodMinutes: editingShift.gracePeriodMinutes ?? 15,
        breakDurationMinutes: editingShift.breakDurationMinutes ?? 30,
        expectedHours: editingShift.expectedHours ?? 8,
        requiredStaffCount: editingShift.requiredStaffCount ?? 5,
        assignedEmployees: (editingShift.assignedEmployees || []).map((e) => (typeof e === 'object' ? e._id : e)),
        color: editingShift.color || '#0891b2',
        description: editingShift.description || '',
      });
    } else {
      setForm({
        name: '',
        code: '',
        department: 'Nursing Services',
        hospitalBranch: 'MAIN-01',
        category: 'morning',
        startTime: '08:00 AM',
        endTime: '04:00 PM',
        gracePeriodMinutes: 15,
        breakDurationMinutes: 30,
        expectedHours: 8,
        requiredStaffCount: 5,
        assignedEmployees: [],
        color: '#0891b2',
        description: '',
      });
    }
    setErrorMsg('');
  }, [editingShift, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.name || !form.code || !form.startTime || !form.endTime) {
      setErrorMsg('Shift name, code, start time, and end time are required.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      if (editingShift) {
        await hrService.updateShift(editingShift._id, form);
      } else {
        await hrService.createShift(form);
      }
      onSuccess?.();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to save shift configuration.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleEmployee = (empId) => {
    setForm((prev) => {
      const exists = prev.assignedEmployees.includes(empId);
      return {
        ...prev,
        assignedEmployees: exists
          ? prev.assignedEmployees.filter((id) => id !== empId)
          : [...prev.assignedEmployees, empId],
      };
    });
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(3px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '680px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '10px',
                background: '#e0f2fe',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#0284c7',
              }}
            >
              <Clock size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: '#0f172a' }}>
                {editingShift ? 'Edit Shift Configuration' : 'Create New Hospital Shift'}
              </h3>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748b' }}>
                Define shift schedules, duty categories, break rules, and department quotas.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '0.25rem',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: '#fef2f2',
                border: '1px solid #fee2e2',
                color: '#dc2626',
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                fontSize: '0.85rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Basic Fields */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Shift Name *
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Morning General Ward"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Shift Code * (Uppercase)
              </label>
              <input
                type="text"
                required
                placeholder="e.g. MORN-GEN"
                value={form.code}
                onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })}
                disabled={!!editingShift}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                  background: editingShift ? '#f1f5f9' : '#ffffff',
                }}
              />
            </div>
          </div>

          {/* Department & Category */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Department
              </label>
              <select
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  background: '#ffffff',
                  boxSizing: 'border-box',
                }}
              >
                <option value="All Departments">All Departments</option>
                <option value="Nursing Services">Nursing Services</option>
                <option value="General Medicine">General Medicine</option>
                <option value="Emergency Medicine">Emergency Medicine</option>
                <option value="General Surgery">General Surgery</option>
                <option value="Cardiology">Cardiology</option>
                <option value="Pathology & Laboratory">Pathology & Laboratory</option>
                <option value="Radiology & Imaging">Radiology & Imaging</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Shift Category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  background: '#ffffff',
                  boxSizing: 'border-box',
                }}
              >
                <option value="morning">Morning (05:00 AM – 12:00 PM)</option>
                <option value="afternoon">Afternoon (12:00 PM – 04:00 PM)</option>
                <option value="evening">Evening (04:00 PM – 09:00 PM)</option>
                <option value="night">Night (09:00 PM – 05:00 AM)</option>
                <option value="rotational">Rotational</option>
                <option value="general">General</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Color Theme
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="color"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  style={{
                    width: '40px',
                    height: '36px',
                    padding: '2px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    cursor: 'pointer',
                  }}
                />
                <input
                  type="text"
                  value={form.color}
                  onChange={(e) => setForm({ ...form, color: e.target.value })}
                  style={{
                    flex: 1,
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    boxSizing: 'border-box',
                  }}
                />
              </div>
            </div>
          </div>

          {/* Timings */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Start Time * (e.g. 08:00 AM or 08:00)
              </label>
              <input
                type="text"
                required
                placeholder="08:00 AM"
                value={form.startTime}
                onChange={(e) => setForm({ ...form, startTime: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                End Time * (e.g. 04:00 PM or 16:00)
              </label>
              <input
                type="text"
                required
                placeholder="04:00 PM"
                value={form.endTime}
                onChange={(e) => setForm({ ...form, endTime: e.target.value })}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.75rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          {/* Rules: Staff Quota, Grace Period, Break Duration, Expected Hours */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                Required Staff Quota
              </label>
              <input
                type="number"
                min="1"
                value={form.requiredStaffCount}
                onChange={(e) => setForm({ ...form, requiredStaffCount: parseInt(e.target.value, 10) || 1 })}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                Grace Period (mins)
              </label>
              <input
                type="number"
                min="0"
                value={form.gracePeriodMinutes}
                onChange={(e) => setForm({ ...form, gracePeriodMinutes: parseInt(e.target.value, 10) || 0 })}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                Break Duration (mins)
              </label>
              <input
                type="number"
                min="0"
                value={form.breakDurationMinutes}
                onChange={(e) => setForm({ ...form, breakDurationMinutes: parseInt(e.target.value, 10) || 0 })}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#334155', marginBottom: '0.25rem' }}>
                Expected Work Hours
              </label>
              <input
                type="number"
                min="1"
                value={form.expectedHours}
                onChange={(e) => setForm({ ...form, expectedHours: parseInt(e.target.value, 10) || 8 })}
                style={{
                  width: '100%',
                  padding: '0.5rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          </div>

          {/* Description */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Shift Operational Description
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Standard daytime nursing coverage for inpatient ward monitoring and medication delivery."
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
                resize: 'vertical',
              }}
            />
          </div>

          {/* Employee Default Assignment List */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <Users size={15} />
                <span>Default Assigned Personnel ({form.assignedEmployees.length})</span>
              </label>
              <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                Quota Target: {form.requiredStaffCount} staff
              </span>
            </div>
            <div
              style={{
                maxHeight: '160px',
                overflowY: 'auto',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                padding: '0.5rem',
                background: '#f8fafc',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
                gap: '0.4rem',
              }}
            >
              {allEmployees.map((emp) => {
                const isSelected = form.assignedEmployees.includes(emp._id);
                return (
                  <div
                    key={emp._id}
                    onClick={() => toggleEmployee(emp._id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.5rem',
                      padding: '0.4rem 0.6rem',
                      borderRadius: '6px',
                      background: isSelected ? '#e0f2fe' : '#ffffff',
                      border: isSelected ? '1px solid #0284c7' : '1px solid #cbd5e1',
                      cursor: 'pointer',
                      fontSize: '0.8rem',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={() => {}} // handled by parent div
                      style={{ cursor: 'pointer' }}
                    />
                    <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      <strong style={{ color: '#0f172a' }}>{emp.firstName} {emp.lastName}</strong>
                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>{emp.designation || emp.roleName}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              paddingTop: '0.75rem',
              borderTop: '1px solid #e2e8f0',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '0.55rem 1rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                padding: '0.55rem 1.25rem',
                borderRadius: '8px',
                border: 'none',
                background: '#0891b2',
                color: '#ffffff',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              {submitting ? 'Saving...' : editingShift ? 'Update Shift' : 'Create Shift'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

