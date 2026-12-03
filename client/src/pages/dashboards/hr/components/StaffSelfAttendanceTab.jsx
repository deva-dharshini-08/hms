/**
 * Reusable Staff Self-Service Attendance Tab
 *
 * Allows any eligible non-patient staff member to:
 * - View today's attendance status, check-in/out times, working hours & late minutes
 * - Perform self check-in, check-out, and break start/end
 * - View monthly attendance summary KPIs and filterable attendance history
 * - Submit attendance correction requests and track correction review status
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Clock,
  LogIn,
  LogOut,
  Calendar,
  RefreshCw,
  AlertCircle,
  Edit3,
  CheckCircle2,
  Camera,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../../../context/useAuth';
import { hrService } from '../../../../services/hr.service';
import { unwrapData } from '../../../../utils/apiResponse';
import AttendanceCorrectionModal from './AttendanceCorrectionModal';
import FaceAttendanceModal from './FaceAttendanceModal';

const STATUS_META = {
  present: { bg: '#dcfce7', text: '#15803d', label: 'Present' },
  checked_in: { bg: '#e0f2fe', text: '#0369a1', label: 'Checked In' },
  late: { bg: '#fef3c7', text: '#b45309', label: 'Late' },
  half_day: { bg: '#ffedd5', text: '#c2410c', label: 'Half Day' },
  on_leave: { bg: '#e0e7ff', text: '#4338ca', label: 'On Leave' },
  absent: { bg: '#fee2e2', text: '#b91c1c', label: 'Absent' },
  holiday: { bg: '#f3e8ff', text: '#7e22ce', label: 'Holiday' },
  weekly_off: { bg: '#f1f5f9', text: '#475569', label: 'Weekly Off' },
  missing_checkout: { bg: '#fef2f2', text: '#dc2626', label: 'Missing Check-Out' },
  not_checked_in: { bg: '#f8fafc', text: '#64748b', label: 'Not Checked In' },
};

const CORRECTION_META = {
  none: { bg: '#f8fafc', text: '#64748b', label: 'None' },
  pending: { bg: '#fef3c7', text: '#b45309', label: 'Pending Review' },
  approved: { bg: '#dcfce7', text: '#15803d', label: 'Approved' },
  rejected: { bg: '#fee2e2', text: '#b91c1c', label: 'Rejected' },
};

function renderBadge(meta, fallbackLabel) {
  const c = meta || { bg: '#f1f5f9', text: '#475569', label: fallbackLabel || 'Unknown' };
  return (
    <span
      style={{
        background: c.bg,
        color: c.text,
        padding: '0.2rem 0.6rem',
        borderRadius: '9999px',
        fontSize: '0.73rem',
        fontWeight: 700,
        display: 'inline-flex',
        alignItems: 'center',
      }}
    >
      {c.label}
    </span>
  );
}

function formatDateInTimezone(date = new Date(), timezone) {
  try {
    const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date);
  } catch {
    const d = date instanceof Date ? date : new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
}

export default function StaffSelfAttendanceTab() {
  const { user } = useAuth();
  const userId = user?._id || user?.id || '';
  const roleName = (user?.roleName || user?.role?.name || user?.role || '').toString().toUpperCase();
  const isPatient = roleName === 'PATIENT';

  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [statusFilter, setStatusFilter] = useState('all');

  const [records, setRecords] = useState([]);
  const [stats, setStats] = useState(null);
  const [todayRecord, setTodayRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const [selectedRecord, setSelectedRecord] = useState(null);
  const [isCorrectionOpen, setIsCorrectionOpen] = useState(false);
  const [faceStatus, setFaceStatus] = useState(null);
  const [faceModalMode, setFaceModalMode] = useState('check_in');
  const [isFaceModalOpen, setIsFaceModalOpen] = useState(false);

  const loadMyAttendance = useCallback(async () => {
    if (!userId || isPatient) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const [res, faceRes] = await Promise.all([
        hrService.getEmployeeAttendanceHistory(userId, {
          month,
          year,
          status: statusFilter,
          limit: 100,
        }),
        hrService.getFaceAttendanceStatus().catch(() => null),
      ]);
      const data = unwrapData(res, {});
      const list = Array.isArray(data?.records) ? data.records : [];
      setRecords(list);
      setStats(data?.stats || null);
      if (faceRes) {
        setFaceStatus(unwrapData(faceRes, null));
      }

      const resolvedTodayStr = data?.todayDateStr || formatDateInTimezone(new Date(), data?.timezone);
      const todayMatch =
        list.find((r) => r.dateStr === resolvedTodayStr) ||
        list.find((r) => r.checkIn && !r.checkOut) ||
        null;
      setTodayRecord(todayMatch);
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Unable to load your attendance records.');
    } finally {
      setLoading(false);
    }
  }, [userId, isPatient, month, year, statusFilter]);

  useEffect(() => {
    loadMyAttendance();
  }, [loadMyAttendance]);

  if (isPatient) {
    return (
      <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', padding: '1.25rem', color: '#b91c1c' }}>
        Staff attendance is not available for patient accounts.
      </div>
    );
  }

  const handleDeleteFaceTemplate = async () => {
    if (!window.confirm('Delete your enrolled biometric face template? You will need to re-enroll or request an exception before Face Check-In.')) {
      return;
    }
    setActionLoading(true);
    setErrorMsg('');
    setSuccessMsg('');
    try {
      await hrService.deleteFaceTemplate();
      setSuccessMsg('Your biometric face template has been deleted.');
      await loadMyAttendance();
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || err?.message || 'Failed to delete face template.');
    } finally {
      setActionLoading(false);
    }
  };

  const openFaceAttendance = (mode) => {
    setErrorMsg('');
    setSuccessMsg('');
    const hasException = faceStatus?.nonBiometricException?.status === 'approved';
    if (!faceStatus?.enrolled && !hasException) {
      setFaceModalMode('enroll');
      setIsFaceModalOpen(true);
      return;
    }
    setFaceModalMode(mode);
    setIsFaceModalOpen(true);
  };

  const isCheckedInNow = Boolean(todayRecord?.checkIn && !todayRecord?.checkOut);
  const isCompletedToday = Boolean(todayRecord?.checkIn && todayRecord?.checkOut);
  const canCheckIn = !todayRecord?.checkIn && !isCompletedToday;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Today's Status & Quick Actions Card */}
      <div
        style={{
          background: '#ffffff',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          padding: '1.25rem 1.5rem',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>
              My Attendance
            </h2>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              Daily check-in/out, working hours, monthly history, and correction requests.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              disabled={!canCheckIn || actionLoading}
              onClick={() => openFaceAttendance('check_in')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: canCheckIn ? '#0891b2' : '#cbd5e1',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.05rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: canCheckIn && !actionLoading ? 'pointer' : 'not-allowed',
              }}
            >
              <LogIn size={15} />
              <span>Check In</span>
            </button>

            <button
              type="button"
              disabled={!isCheckedInNow || actionLoading}
              onClick={() => openFaceAttendance('check_out')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                background: isCheckedInNow ? '#0e7490' : '#cbd5e1',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '0.55rem 1.05rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                cursor: isCheckedInNow && !actionLoading ? 'pointer' : 'not-allowed',
              }}
            >
              <LogOut size={15} />
              <span>Check Out</span>
            </button>
          </div>
        </div>

        {/* Today's Snapshot Strip */}
        <div
          style={{
            marginTop: '1rem',
            padding: '0.9rem 1rem',
            background: '#f8fafc',
            borderRadius: '10px',
            border: '1px solid #e2e8f0',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.75rem',
          }}
        >
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>TODAY&apos;S STATUS</div>
            <div style={{ marginTop: '0.3rem' }}>
              {renderBadge(STATUS_META[todayRecord?.status || 'not_checked_in'], todayRecord?.status)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>SHIFT</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', marginTop: '0.25rem' }}>
              {todayRecord?.shiftName || 'General Shift'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>CHECK-IN</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', marginTop: '0.25rem' }}>
              {todayRecord?.checkIn ? new Date(todayRecord.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>CHECK-OUT</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', marginTop: '0.25rem' }}>
              {todayRecord?.checkOut ? new Date(todayRecord.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>WORKING HOURS</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0891b2', marginTop: '0.25rem' }}>
              {todayRecord?.workingHours ? `${todayRecord.workingHours}h` : '0h'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>BREAK DURATION</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a', marginTop: '0.25rem' }}>
              {todayRecord?.totalBreakMinutes ? `${todayRecord.totalBreakMinutes} mins` : '0 mins'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 600 }}>LATE ARRIVAL</div>
            <div style={{ fontSize: '0.88rem', fontWeight: 600, color: todayRecord?.lateMinutes > 0 ? '#b45309' : '#0f172a', marginTop: '0.25rem' }}>
              {todayRecord?.lateMinutes > 0 ? `${todayRecord.lateMinutes} mins` : 'On Time'}
            </div>
          </div>
        </div>

        {/* Biometric Face Enrollment & Consent Strip */}
        <div
          style={{
            marginTop: '0.85rem',
            padding: '0.75rem 1rem',
            background: faceStatus?.enrolled ? '#f0fdf4' : '#fffbeb',
            borderRadius: '10px',
            border: `1px solid ${faceStatus?.enrolled ? '#bbf7d0' : '#fde68a'}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', fontSize: '0.82rem', color: '#334155' }}>
            <ShieldCheck size={17} color={faceStatus?.enrolled ? '#15803d' : '#b45309'} />
            <span>
              <strong>Biometric Face Status:</strong>{' '}
              {faceStatus?.enrolled
                ? 'Enrolled & Active (128-D Encrypted Neural Template)'
                : faceStatus?.requiresReEnrollment
                  ? 'Model Updated — Please Re-Enroll Face'
                  : faceStatus?.nonBiometricException?.status === 'approved'
                    ? 'Approved Non-Biometric Exception'
                    : faceStatus?.nonBiometricException?.status === 'pending'
                      ? 'Non-Biometric Exception Pending HR Review'
                      : 'Not Enrolled — Enroll your face before Check In'}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setFaceModalMode('enroll');
                setIsFaceModalOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.35rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                fontSize: '0.78rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Camera size={13} />
              <span>{faceStatus?.enrolled ? 'Re-Enroll Face' : 'Enroll Face'}</span>
            </button>

            {faceStatus?.enrolled && (
              <button
                type="button"
                onClick={handleDeleteFaceTemplate}
                disabled={actionLoading}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #fecaca',
                  background: '#ffffff',
                  color: '#b91c1c',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                <Trash2 size={13} />
                <span>Delete Face Data</span>
              </button>
            )}

            {faceStatus?.nonBiometricException?.status !== 'approved' && (
              <button
                type="button"
                onClick={() => {
                  setFaceModalMode('exception');
                  setIsFaceModalOpen(true);
                }}
                style={{
                  padding: '0.35rem 0.75rem',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#475569',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Request Exception
              </button>
            )}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1rem', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#b91c1c', fontSize: '0.85rem' }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {successMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.75rem 1rem', background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '10px', color: '#15803d', fontSize: '0.85rem' }}>
          <CheckCircle2 size={16} />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Monthly Summary KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '0.85rem' }}>
        <div style={{ background: '#ffffff', border: '1px solid #bbf7d0', borderRadius: '12px', padding: '0.9rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 600 }}>Present Days</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#15803d', marginTop: '0.2rem' }}>{stats?.presentDays ?? 0}</div>
        </div>
        <div style={{ background: '#ffffff', border: '1px solid #fde68a', borderRadius: '12px', padding: '0.9rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#854d0e', fontWeight: 600 }}>Late Days</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#b45309', marginTop: '0.2rem' }}>{stats?.lateDays ?? 0}</div>
        </div>
        <div style={{ background: '#ffffff', border: '1px solid #fed7aa', borderRadius: '12px', padding: '0.9rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#9a3412', fontWeight: 600 }}>Half Days</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#c2410c', marginTop: '0.2rem' }}>{stats?.halfDays ?? 0}</div>
        </div>
        <div style={{ background: '#ffffff', border: '1px solid #fecaca', borderRadius: '12px', padding: '0.9rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#991b1b', fontWeight: 600 }}>Absent Days</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#b91c1c', marginTop: '0.2rem' }}>{stats?.absentDays ?? 0}</div>
        </div>
        <div style={{ background: '#ffffff', border: '1px solid #c7d2fe', borderRadius: '12px', padding: '0.9rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#3730a3', fontWeight: 600 }}>Leave Days</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#4338ca', marginTop: '0.2rem' }}>{stats?.leaveDays ?? 0}</div>
        </div>
        <div style={{ background: '#ffffff', border: '1px solid #bae6fd', borderRadius: '12px', padding: '0.9rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#0369a1', fontWeight: 600 }}>Total Hours</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700, color: '#0891b2', marginTop: '0.2rem' }}>{stats?.totalWorkingHours ?? 0}h</div>
        </div>
      </div>

      {/* Monthly History Table */}
      <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Calendar size={17} style={{ color: '#0891b2' }} />
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>Monthly Attendance History</h3>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              style={{ padding: '0.4rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {new Date(2026, i, 1).toLocaleString('en-US', { month: 'long' })}
                </option>
              ))}
            </select>

            <input
              type="number"
              min={2020}
              max={2035}
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              style={{ width: '85px', padding: '0.4rem 0.65rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            />

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              style={{ padding: '0.4rem 0.7rem', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            >
              <option value="all">All Statuses</option>
              <option value="present">Present</option>
              <option value="late">Late</option>
              <option value="half_day">Half Day</option>
              <option value="absent">Absent</option>
              <option value="on_leave">On Leave</option>
              <option value="holiday">Holiday</option>
              <option value="weekly_off">Weekly Off</option>
            </select>
          </div>
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#64748b' }}>
            <RefreshCw className="animate-spin" size={24} style={{ margin: '0 auto 0.6rem auto', color: '#0891b2' }} />
            <p style={{ margin: 0, fontSize: '0.88rem' }}>Loading your attendance history...</p>
          </div>
        ) : records.length > 0 ? (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Date</th>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Shift</th>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Check-In</th>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Check-Out</th>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Hours</th>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Status</th>
                  <th style={{ padding: '0.7rem 0.75rem' }}>Correction</th>
                  <th style={{ padding: '0.7rem 0.75rem', textAlign: 'right' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '0.7rem 0.75rem', fontWeight: 600, color: '#0f172a' }}>{r.dateStr}</td>
                    <td style={{ padding: '0.7rem 0.75rem', color: '#475569' }}>{r.shiftName || 'General Shift'}</td>
                    <td style={{ padding: '0.7rem 0.75rem', color: '#334155' }}>
                      {r.checkIn ? new Date(r.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', color: '#334155' }}>
                      {r.checkOut ? new Date(r.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', color: '#0f172a', fontWeight: 600 }}>
                      {r.workingHours ?? 0}h
                      {r.lateMinutes > 0 && (
                        <span style={{ display: 'block', fontSize: '0.72rem', color: '#b45309', fontWeight: 400 }}>
                          Late {r.lateMinutes}m
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem' }}>
                      {renderBadge(STATUS_META[r.status], r.status)}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem' }}>
                      {renderBadge(CORRECTION_META[r.correctionStatus || 'none'], r.correctionStatus)}
                      {r.correctionRequest?.reviewerRemarks && (
                        <div style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem' }}>
                          {r.correctionRequest.reviewerRemarks}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', textAlign: 'right' }}>
                      {r.correctionStatus !== 'pending' && (
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedRecord(r);
                            setIsCorrectionOpen(true);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.3rem',
                            background: '#f8fafc',
                            border: '1px solid #cbd5e1',
                            borderRadius: '6px',
                            padding: '0.3rem 0.6rem',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            color: '#334155',
                            cursor: 'pointer',
                          }}
                        >
                          <Edit3 size={12} />
                          <span>Request Correction</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div style={{ textAlign: 'center', padding: '3rem', color: '#94a3b8' }}>
            <Clock size={34} style={{ margin: '0 auto 0.6rem auto', color: '#cbd5e1' }} />
            <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', fontWeight: 600 }}>No Attendance Records Found</p>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem' }}>No attendance logs matched the selected month and filters.</p>
          </div>
        )}
      </div>

      <AttendanceCorrectionModal
        isOpen={isCorrectionOpen}
        onClose={() => setIsCorrectionOpen(false)}
        record={selectedRecord}
        mode="request"
        currentUser={user}
        onSuccess={loadMyAttendance}
      />

      <FaceAttendanceModal
        isOpen={isFaceModalOpen}
        onClose={() => setIsFaceModalOpen(false)}
        mode={faceModalMode}
        faceStatus={faceStatus}
        onSuccess={async (_, m) => {
          const msgMap = {
            enroll: 'Face template enrolled securely.',
            check_in: 'Morning Check-In verified and recorded.',
            check_out: 'Evening Check-Out verified and recorded.',
            exception: 'Non-biometric exception request submitted for HR review.',
          };
          setSuccessMsg(msgMap[m] || 'Action completed.');
          await loadMyAttendance();
        }}
      />
    </div>
  );
}
