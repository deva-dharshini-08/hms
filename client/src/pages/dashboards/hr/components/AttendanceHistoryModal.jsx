/**
 * Attendance History Modal
 * 
 * Displays historical attendance records and calculated period totals
 * for a specific employee.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  Clock,
  User,
  CheckCircle2,
  AlertCircle,
  X,
  RefreshCw,
  FileText,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

export default function AttendanceHistoryModal({
  isOpen,
  onClose,
  employee,
  currentUser,
}) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [page, setPage] = useState(1);

  const fetchHistory = useCallback(async () => {
    if (!employee?._id && !employee?.id) return;
    const empId = employee._id || employee.id;
    setLoading(true);
    try {
      const res = await hrService.getEmployeeAttendanceHistory(empId, {
        status,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        limit: 15,
      });
      setData(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Failed to load employee attendance history:', err);
    } finally {
      setLoading(false);
    }
  }, [employee, status, startDate, endDate, page]);

  useEffect(() => {
    if (isOpen) {
      fetchHistory();
    }
  }, [isOpen, fetchHistory]);

  if (!isOpen || !employee) return null;

  const stats = data?.stats || {};
  const records = data?.records || [];
  const pagination = data?.pagination || { total: 0, totalPages: 1 };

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
          maxWidth: '850px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.5rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: '#0891b2',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
              }}
            >
              {employee.firstName ? employee.firstName.charAt(0) : 'E'}
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>
                Attendance History — {employee.firstName ? `${employee.firstName} ${employee.lastName || ''}`.trim() : 'Staff Member'}
              </h3>
              <div style={{ fontSize: '0.8rem', color: '#64748b', marginTop: '0.2rem' }}>
                {employee.department || 'General Medicine'} • {employee.designation || 'Staff'} • ID: {employee.employeeId || 'N/A'}
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: '#ffffff',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.4rem',
              cursor: 'pointer',
              color: '#64748b',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Filters & Statistics */}
        <div style={{ padding: '1rem 1.5rem', borderBottom: '1px solid #e2e8f0', background: '#ffffff' }}>
          {/* Statistical KPI Row */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(110px, 1fr))',
              gap: '0.6rem',
              marginBottom: '1rem',
            }}
          >
            <div style={{ background: '#f8fafc', padding: '0.6rem', borderRadius: '8px', border: '1px solid #e2e8f0', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#64748b', display: 'block' }}>Total Logged</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0f172a' }}>{stats.totalDays ?? 0}</span>
            </div>
            <div style={{ background: '#f0fdf4', padding: '0.6rem', borderRadius: '8px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#166534', display: 'block' }}>Present</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#15803d' }}>{stats.presentDays ?? 0}</span>
            </div>
            <div style={{ background: '#fefce8', padding: '0.6rem', borderRadius: '8px', border: '1px solid #fde68a', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#854d0e', display: 'block' }}>Late</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#b45309' }}>{stats.lateDays ?? 0}</span>
            </div>
            <div style={{ background: '#fff7ed', padding: '0.6rem', borderRadius: '8px', border: '1px solid #fed7aa', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#9a3412', display: 'block' }}>Half-Day</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#c2410c' }}>{stats.halfDays ?? 0}</span>
            </div>
            <div style={{ background: '#fef2f2', padding: '0.6rem', borderRadius: '8px', border: '1px solid #fecaca', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#991b1b', display: 'block' }}>Absent</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#b91c1c' }}>{stats.absentDays ?? 0}</span>
            </div>
            <div style={{ background: '#e0e7ff', padding: '0.6rem', borderRadius: '8px', border: '1px solid #c7d2fe', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#3730a3', display: 'block' }}>Leave</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#4338ca' }}>{stats.leaveDays ?? 0}</span>
            </div>
            <div style={{ background: '#e0f2fe', padding: '0.6rem', borderRadius: '8px', border: '1px solid #bae6fd', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#0369a1', display: 'block' }}>Work Hours</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0891b2' }}>{stats.totalWorkingHours ?? 0}h</span>
            </div>
            <div style={{ background: '#f0fdf4', padding: '0.6rem', borderRadius: '8px', border: '1px solid #bbf7d0', textAlign: 'center' }}>
              <span style={{ fontSize: '0.7rem', color: '#166534', display: 'block' }}>Attendance %</span>
              <span style={{ fontSize: '1.1rem', fontWeight: 700, color: '#15803d' }}>{stats.attendancePercentage ?? 0}%</span>
            </div>
          </div>

          {/* Date range & status filters */}
          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ color: '#64748b' }}>From:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setPage(1);
                }}
                style={{ padding: '0.35rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
              <span style={{ color: '#64748b' }}>To:</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setPage(1);
                }}
                style={{ padding: '0.35rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
              />
            </div>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              style={{ padding: '0.35rem 0.6rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.8rem' }}
            >
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late Arrival</option>
              <option value="half_day">Half-Day</option>
              <option value="on_leave">On Leave</option>
              <option value="absent">Absent</option>
            </select>

            </div>
        </div>

        {/* Table of Records */}
        <div style={{ flex: 1, padding: '1rem 1.5rem', overflowY: 'auto' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
              <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 0.5rem auto', color: '#0891b2' }} />
              <p style={{ margin: 0, fontSize: '0.85rem' }}>Loading attendance records...</p>
            </div>
          ) : records.length > 0 ? (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                    <th style={{ padding: '0.5rem' }}>Date</th>
                    <th style={{ padding: '0.5rem' }}>Shift</th>
                    <th style={{ padding: '0.5rem' }}>Check-In</th>
                    <th style={{ padding: '0.5rem' }}>Check-Out</th>
                    <th style={{ padding: '0.5rem' }}>Working Hours</th>
                    <th style={{ padding: '0.5rem' }}>Late / Early</th>
                    <th style={{ padding: '0.5rem' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => (
                    <tr key={r._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '0.6rem 0.5rem', fontWeight: 600, color: '#0f172a' }}>{r.dateStr}</td>
                      <td style={{ padding: '0.6rem 0.5rem', color: '#475569' }}>{r.shiftName || 'General Shift'}</td>
                      <td style={{ padding: '0.6rem 0.5rem', color: '#334155' }}>
                        {r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td style={{ padding: '0.6rem 0.5rem', color: '#334155' }}>
                        {r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                      </td>
                      <td style={{ padding: '0.6rem 0.5rem', fontWeight: 600, color: '#0f172a' }}>
                        {r.workingHours ? `${r.workingHours} hrs` : '—'}
                      </td>
                      <td style={{ padding: '0.6rem 0.5rem', color: '#64748b' }}>
                        {r.lateMinutes > 0 ? <span style={{ color: '#b45309' }}>+{r.lateMinutes}m late</span> : null}
                        {r.earlyDepartureMinutes > 0 ? <span style={{ color: '#b91c1c', marginLeft: '0.3rem' }}>-{r.earlyDepartureMinutes}m early</span> : null}
                        {!r.lateMinutes && !r.earlyDepartureMinutes && 'On Time'}
                      </td>
                      <td style={{ padding: '0.6rem 0.5rem' }}>
                        <span
                          style={{
                            background:
                              r.status === 'present'
                                ? '#dcfce7'
                                : r.status === 'late'
                                ? '#fef3c7'
                                : r.status === 'half_day'
                                ? '#ffedd5'
                                : r.status === 'on_leave'
                                ? '#e0e7ff'
                                : '#fee2e2',
                            color:
                              r.status === 'present'
                                ? '#15803d'
                                : r.status === 'late'
                                ? '#b45309'
                                : r.status === 'half_day'
                                ? '#c2410c'
                                : r.status === 'on_leave'
                                ? '#4338ca'
                                : '#b91c1c',
                            padding: '0.2rem 0.45rem',
                            borderRadius: '4px',
                            fontSize: '0.7rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                          }}
                        >
                          {r.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '2.5rem', color: '#94a3b8' }}>
              <Calendar size={32} style={{ margin: '0 auto 0.5rem auto', color: '#cbd5e1' }} />
              <p style={{ margin: 0, fontSize: '0.85rem' }}>No attendance events found for the selected period.</p>
            </div>
          )}
        </div>

        {/* Footer with Pagination */}
        <div
          style={{
            padding: '0.85rem 1.5rem',
            borderTop: '1px solid #e2e8f0',
            background: '#f8fafc',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
            Showing page {page} of {pagination.totalPages || 1} ({pagination.total} records)
          </span>

          <div style={{ display: 'flex', gap: '0.4rem' }}>
            <button
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.3rem 0.6rem',
                cursor: page <= 1 ? 'not-allowed' : 'pointer',
                color: page <= 1 ? '#94a3b8' : '#334155',
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <button
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '0.3rem 0.6rem',
                cursor: page >= pagination.totalPages ? 'not-allowed' : 'pointer',
                color: page >= pagination.totalPages ? '#94a3b8' : '#334155',
              }}
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

