/**
 * Attendance Check-In / Check-Out Modal
 * 
 * Supports swift check-in, check-out, and break management
 * with shift auto-assignment and real-time server validation.
 */

import { useState, useEffect } from 'react';
import {
  Clock,
  LogIn,
  LogOut,
  Coffee,
  AlertCircle,
  X,
  User,
  Calendar,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function AttendanceCheckInOutModal({
  isOpen,
  onClose,
  initialMode = 'check_in', // 'check_in' | 'check_out' | 'break'
  initialEmployee = null,
  shifts = [],
  employees = [],
  onSuccess,
  currentUser,
}) {
  const [mode, setMode] = useState(initialMode);
  const [employeeId, setEmployeeId] = useState('');
  const [shiftId, setShiftId] = useState('');
  const [customTime, setCustomTime] = useState('');
  const [breakAction, setBreakAction] = useState('start'); // 'start' | 'end'
  const [breakReason, setBreakReason] = useState('Standard meal/rest break');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isHR =
    currentUser?.roleName === 'HR_STAFF' ||
    currentUser?.roleName === 'HOSPITAL_ADMIN' ||
    currentUser?.roleName === 'SUPER_ADMIN' ||
    ['hr_staff', 'hospital_admin', 'super_admin'].includes(currentUser?.role);

  useEffect(() => {
    if (initialEmployee) {
      setEmployeeId(initialEmployee._id || initialEmployee.id || '');
    } else if (currentUser && !isHR) {
      setEmployeeId(currentUser.id || currentUser._id || '');
    }
  }, [initialEmployee, currentUser, isHR]);

  if (!isOpen) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    const targetEmp = employeeId || (currentUser ? currentUser.id || currentUser._id : '');
    if (!targetEmp) {
      setErrorMsg('Please select an employee.');
      return;
    }

    setSubmitting(true);
    setErrorMsg('');

    try {
      let eventTimestamp = null;
      if (customTime) {
        const todayStr = new Date().toISOString().split('T')[0];
        eventTimestamp = new Date(`${todayStr}T${customTime}:00`).toISOString();
      }

      if (mode === 'check_in') {
        await hrService.checkInAttendance({
          employeeId: targetEmp,
          shiftId: shiftId || undefined,
          checkInTime: eventTimestamp || undefined,
          notes: notes.trim(),
        });
      } else if (mode === 'check_out') {
        await hrService.checkOutAttendance({
          employeeId: targetEmp,
          checkOutTime: eventTimestamp || undefined,
          notes: notes.trim(),
        });
      } else if (mode === 'break') {
        await hrService.recordAttendanceBreak({
          employeeId: targetEmp,
          action: breakAction,
          breakTime: eventTimestamp || undefined,
          reason: breakReason.trim(),
        });
      }

      onSuccess();
      onClose();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || `Failed to record ${mode.replace('_', ' ')}.`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(15, 23, 42, 0.55)',
        backdropFilter: 'blur(3px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '1rem',
      }}
    >
      <div
        style={{
          background: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '520px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header with Mode Switcher */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              type="button"
              onClick={() => {
                setMode('check_in');
                setErrorMsg('');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: mode === 'check_in' ? '#0891b2' : '#ffffff',
                color: mode === 'check_in' ? '#ffffff' : '#64748b',
                border: '1px solid',
                borderColor: mode === 'check_in' ? '#0891b2' : '#cbd5e1',
                borderRadius: '8px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogIn size={14} />
              <span>Check-In</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('check_out');
                setErrorMsg('');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: mode === 'check_out' ? '#0891b2' : '#ffffff',
                color: mode === 'check_out' ? '#ffffff' : '#64748b',
                border: '1px solid',
                borderColor: mode === 'check_out' ? '#0891b2' : '#cbd5e1',
                borderRadius: '8px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <LogOut size={14} />
              <span>Check-Out</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('break');
                setErrorMsg('');
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                background: mode === 'break' ? '#0891b2' : '#ffffff',
                color: mode === 'break' ? '#ffffff' : '#64748b',
                border: '1px solid',
                borderColor: mode === 'break' ? '#0891b2' : '#cbd5e1',
                borderRadius: '8px',
                padding: '0.4rem 0.75rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Coffee size={14} />
              <span>Break</span>
            </button>
          </div>

          <button
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.35rem',
              cursor: 'pointer',
              color: '#64748b',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {errorMsg && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: '#fee2e2',
                color: '#b91c1c',
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                fontSize: '0.85rem',
              }}
            >
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Employee Selection (if HR) */}
          {isHR && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                Select Employee *
              </label>
              <select
                required
                value={employeeId}
                onChange={(e) => setEmployeeId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                }}
              >
                <option value="">-- Choose Employee --</option>
                {employees.map((emp) => (
                  <option key={emp._id || emp.id} value={emp._id || emp.id}>
                    {emp.firstName ? `${emp.firstName} ${emp.lastName || ''}`.trim() : emp.fullName || 'Staff'} ({emp.department || 'Dept'} - {emp.employeeId || 'ID'})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Shift Selection (For Check-In) */}
          {mode === 'check_in' && (
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                Assigned Shift (Optional - Auto-assigned if left blank)
              </label>
              <select
                value={shiftId}
                onChange={(e) => setShiftId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                }}
              >
                <option value="">Default General Shift (09:00 AM – 05:00 PM)</option>
                {shifts.map((s) => (
                  <option key={s._id} value={s._id}>
                    {s.name} ({s.startTime} – {s.endTime})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Break Options (For Break mode) */}
          {mode === 'break' && (
            <>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                  Break Action
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setBreakAction('start')}
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: breakAction === 'start' ? '#0891b2' : '#cbd5e1',
                      background: breakAction === 'start' ? '#e0f2fe' : '#ffffff',
                      color: breakAction === 'start' ? '#0369a1' : '#334155',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    Start Break
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakAction('end')}
                    style={{
                      flex: 1,
                      padding: '0.5rem',
                      borderRadius: '6px',
                      border: '1px solid',
                      borderColor: breakAction === 'end' ? '#0891b2' : '#cbd5e1',
                      background: breakAction === 'end' ? '#e0f2fe' : '#ffffff',
                      color: breakAction === 'end' ? '#0369a1' : '#334155',
                      fontWeight: 600,
                      fontSize: '0.85rem',
                      cursor: 'pointer',
                    }}
                  >
                    End Break
                  </button>
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                  Break Reason
                </label>
                <select
                  value={breakReason}
                  onChange={(e) => setBreakReason(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                  }}
                >
                  <option value="Standard meal/rest break">Standard Lunch / Dinner Break</option>
                  <option value="Coffee / Tea Rest">Coffee / Tea Rest</option>
                  <option value="Clinical de-escalation break">Clinical De-escalation Break</option>
                  <option value="Personal emergency">Personal Emergency</option>
                </select>
              </div>
            </>
          )}

          {/* Optional Custom Time */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
              Timestamp (Leave blank for current server time)
            </label>
            <input
              type="time"
              value={customTime}
              onChange={(e) => setCustomTime(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Remarks */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
              Notes / Remarks (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Verified via desk attendance log"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '0.85rem',
                boxSizing: 'border-box',
              }}
            />
          </div>

          {/* Action buttons */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.5rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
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
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                background: '#0891b2',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.25rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: submitting ? 'not-allowed' : 'pointer',
              }}
            >
              <Clock size={16} />
              <span>
                {submitting
                  ? 'Saving...'
                  : mode === 'check_in'
                  ? 'Confirm Check-In'
                  : mode === 'check_out'
                  ? 'Confirm Check-Out'
                  : `Record Break ${breakAction}`}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

