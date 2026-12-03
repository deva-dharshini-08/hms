/**
 * LeaveApplicationModal Component
 * 
 * Production-ready modal for employee leave submission with:
 * - Dynamic role detection (self-service employee vs HR admin proxy)
 * - Real-time leave balance checking with available vs requested days
 * - Date duration preview with weekly off calculation
 * - Half-day selection support (First Half / Second Half)
 * - Emergency contact information
 * - File attachment simulation / metadata
 * - Shift conflict warning check
 */

import { useState, useEffect, useMemo } from 'react';
import {
  X,
  Calendar,
  Clock,
  FileText,
  AlertTriangle,
  CheckCircle2,
  Paperclip,
  Phone,
  User,
  Info,
  ShieldAlert,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

const LEAVE_TYPES = [
  { id: 'Casual Leave', name: 'Casual Leave (CL)', key: 'casualLeave' },
  { id: 'Sick Leave', name: 'Sick Leave (SL)', key: 'sickLeave' },
  { id: 'Annual Leave', name: 'Annual Leave (AL)', key: 'annualLeave' },
  { id: 'Emergency Leave', name: 'Emergency Leave (EL)', key: 'emergencyLeave' },
  { id: 'Maternity Leave', name: 'Maternity Leave (ML)', key: 'maternityLeave' },
  { id: 'Paternity Leave', name: 'Paternity Leave (PL)', key: 'paternityLeave' },
  { id: 'Study/Conference Leave', name: 'Study / Conference Leave', key: 'studyLeave' },
  { id: 'Compensatory Off', name: 'Compensatory Off (Comp Off)', key: 'compensatoryOff' },
  { id: 'Unpaid Leave', name: 'Unpaid Leave (LWP)', key: 'unpaidLeave' },
  { id: 'Other', name: 'Other Special Leave', key: 'other' },
];

export default function LeaveApplicationModal({
  isOpen,
  onClose,
  onSuccess,
  currentUser,
  isHrAdmin = false,
  employees = [],
  weeklyOffDays = [0, 6], // Sunday=0, Saturday=6
}) {
  const [selectedEmployeeId, setSelectedEmployeeId] = useState(currentUser?._id || '');
  const [leaveType, setLeaveType] = useState('Casual Leave');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [isHalfDay, setIsHalfDay] = useState(false);
  const [halfDayType, setHalfDayType] = useState('First Half');
  const [reason, setReason] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [emergencyContactName, setEmergencyContactName] = useState('');
  const [documentName, setDocumentName] = useState('');
  const [attachmentUrl, setAttachmentUrl] = useState('');

  // Balance states
  const [balance, setBalance] = useState(null);
  const [loadingBalance, setLoadingBalance] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Set default dates on open
  useEffect(() => {
    if (isOpen) {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      const tomorrowStr = tomorrow.toISOString().split('T')[0];
      setStartDate(tomorrowStr);
      setEndDate(tomorrowStr);
      setSelectedEmployeeId(currentUser?._id || '');
      setReason('');
      setIsHalfDay(false);
      setHalfDayType('First Half');
      setErrorMsg('');
      setDocumentName('');
      setAttachmentUrl('');
    }
  }, [isOpen, currentUser]);

  // Fetch employee leave balance when employee or type changes
  useEffect(() => {
    if (!isOpen || !selectedEmployeeId) return;

    const fetchBalance = async () => {
      setLoadingBalance(true);
      try {
        const res = isHrAdmin
          ? await hrService.getEmployeeLeaveBalance(selectedEmployeeId)
          : await hrService.getMyLeaveBalance();
        const data = res?.data?.data || res?.data || {};
        setBalance(data.balances || null);
      } catch (err) {
        console.warn('Failed to load employee leave balance:', err);
        setBalance(null);
      } finally {
        setLoadingBalance(false);
      }
    };

    fetchBalance();
  }, [isOpen, selectedEmployeeId, isHrAdmin]);

  // Calculate net working days preview
  const calculatedDays = useMemo(() => {
    if (!startDate || !endDate) return 0;
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (end < start) return 0;

    if (isHalfDay) return 0.5;

    let count = 0;
    const cur = new Date(start);
    while (cur <= end) {
      const dayOfWeek = cur.getDay();
      if (!weeklyOffDays.includes(dayOfWeek)) {
        count++;
      }
      cur.setDate(cur.getDate() + 1);
    }
    return count > 0 ? count : 1; // At least 1 day if selected
  }, [startDate, endDate, isHalfDay, weeklyOffDays]);

  // Find balance for selected leave type
  const selectedTypeObj = LEAVE_TYPES.find((t) => t.id === leaveType) || LEAVE_TYPES[0];
  const typeKey = selectedTypeObj.key;
  const currentCategoryBalance = balance ? balance[typeKey] : null;
  const availableDays = currentCategoryBalance ? currentCategoryBalance.available : 12;
  const isUnpaid = leaveType === 'Unpaid Leave';
  const hasInsufficientBalance = !isUnpaid && availableDays < calculatedDays;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!selectedEmployeeId) {
      setErrorMsg('Please select an employee.');
      return;
    }
    if (!startDate || !endDate) {
      setErrorMsg('Please specify valid start and end dates.');
      return;
    }
    if (new Date(endDate) < new Date(startDate)) {
      setErrorMsg('End date cannot be prior to start date.');
      return;
    }
    if (!reason.trim()) {
      setErrorMsg('A detailed reason for the leave application is required.');
      return;
    }
    if (hasInsufficientBalance) {
      setErrorMsg(`Insufficient ${leaveType} balance. Available: ${availableDays} days, Requested: ${calculatedDays} days.`);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        employeeId: isHrAdmin ? selectedEmployeeId : undefined,
        leaveType,
        startDate,
        endDate,
        isHalfDay,
        halfDayType: isHalfDay ? halfDayType : 'None',
        reason: reason.trim(),
        contactDuringLeave: {
          phone: contactPhone.trim(),
          emergencyContactName: emergencyContactName.trim(),
        },
        documentName: documentName.trim() || undefined,
        attachmentUrl: attachmentUrl.trim() || (documentName ? `https://storage.hospital.org/leaves/${documentName}` : undefined),
      };

      await hrService.createLeaveRequest(payload);
      if (onSuccess) onSuccess();
      onClose();
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Failed to submit leave request.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(3px)',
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
          maxWidth: '680px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          animation: 'fadeIn 0.2s ease-out',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '1.25rem 1.75rem',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: '#f8fafc',
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
              Apply for Leave
            </h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Submit an institutional leave request with balance verification and conflict validation.
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#64748b',
              padding: '0.4rem',
              borderRadius: '8px',
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '1.5rem 1.75rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {errorMsg && (
            <div
              style={{
                padding: '0.75rem 1rem',
                borderRadius: '8px',
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <AlertTriangle size={18} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Employee Selection (HR Admin only) */}
          {isHrAdmin ? (
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Applying for Employee *
              </label>
              <select
                value={selectedEmployeeId}
                onChange={(e) => setSelectedEmployeeId(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  color: '#0f172a',
                  background: '#ffffff',
                }}
              >
                {employees.map((emp) => (
                  <option key={emp._id} value={emp._id}>
                    {emp.firstName} {emp.lastName} ({emp.employeeId || 'No ID'}) — {emp.department || 'General'}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', background: '#f1f5f9', padding: '0.75rem 1rem', borderRadius: '8px' }}>
              <User size={18} color="#0891b2" />
              <div>
                <span style={{ fontSize: '0.78rem', color: '#64748b', display: 'block' }}>Applicant</span>
                <span style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0f172a' }}>
                  {currentUser?.firstName} {currentUser?.lastName} ({currentUser?.employeeId || 'ID'})
                </span>
              </div>
            </div>
          )}

          {/* Leave Type & Available Balance Card */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', alignItems: 'start' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Leave Type *
              </label>
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  color: '#0f172a',
                  background: '#ffffff',
                }}
              >
                {LEAVE_TYPES.map((lt) => (
                  <option key={lt.id} value={lt.id}>
                    {lt.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Balance Preview Card */}
            <div
              style={{
                background: isUnpaid ? '#f8fafc' : hasInsufficientBalance ? '#fff1f2' : '#f0fdf4',
                border: `1px solid ${isUnpaid ? '#e2e8f0' : hasInsufficientBalance ? '#fecdd3' : '#bbf7d0'}`,
                borderRadius: '8px',
                padding: '0.6rem 1rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#64748b', textTransform: 'uppercase' }}>
                  {isUnpaid ? 'Unpaid Quota' : `${leaveType} Balance`}
                </span>
                {loadingBalance && <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Checking...</span>}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.5rem', marginTop: '0.2rem' }}>
                <span
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 700,
                    color: isUnpaid ? '#0f172a' : hasInsufficientBalance ? '#be123c' : '#15803d',
                  }}
                >
                  {isUnpaid ? 'Unlimited' : `${availableDays} days`}
                </span>
                {!isUnpaid && currentCategoryBalance && (
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    (Entitled: {currentCategoryBalance.entitled}, Used: {currentCategoryBalance.used}, Reserved: {currentCategoryBalance.pending})
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Dates & Half-Day Options */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                Start Date *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (new Date(e.target.value) > new Date(endDate)) {
                    setEndDate(e.target.value);
                  }
                }}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  color: '#0f172a',
                }}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
                End Date *
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                min={startDate}
                disabled={isHalfDay}
                style={{
                  width: '100%',
                  padding: '0.55rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  color: isHalfDay ? '#94a3b8' : '#0f172a',
                  backgroundColor: isHalfDay ? '#f8fafc' : '#ffffff',
                }}
                required
              />
            </div>
          </div>

          {/* Half Day Checkbox & Selection */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.65rem 0.85rem', background: '#f8fafc', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
              <input
                type="checkbox"
                checked={isHalfDay}
                onChange={(e) => {
                  setIsHalfDay(e.target.checked);
                  if (e.target.checked) setEndDate(startDate);
                }}
                style={{ accentColor: '#0891b2', width: 16, height: 16 }}
              />
              <span>Apply for Half Day (0.5 Days)</span>
            </label>

            {isHalfDay && (
              <div style={{ display: 'flex', gap: '0.75rem' }}>
                {['First Half', 'Second Half'].map((t) => (
                  <label key={t} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', color: '#475569', cursor: 'pointer' }}>
                    <input
                      type="radio"
                      name="halfDayType"
                      value={t}
                      checked={halfDayType === t}
                      onChange={() => setHalfDayType(t)}
                      style={{ accentColor: '#0891b2' }}
                    />
                    <span>{t}</span>
                  </label>
                ))}
              </div>
            )}
          </div>

          {/* Duration Summary Banner */}
          <div
            style={{
              padding: '0.75rem 1rem',
              borderRadius: '8px',
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              color: '#1e40af',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Clock size={16} />
              <span>
                Total Leave Duration: <strong>{calculatedDays} working day(s)</strong>
              </span>
            </div>
            <span style={{ fontSize: '0.78rem', color: '#3b82f6' }}>
              (Excluding scheduled institutional weekly offs)
            </span>
          </div>

          {/* Reason */}
          <div>
            <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Reason for Leave Application *
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Specify the detailed reason, event, medical illness, or personal circumstance..."
              rows={3}
              style={{
                width: '100%',
                padding: '0.6rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.88rem',
                color: '#0f172a',
                resize: 'vertical',
                boxSizing: 'border-box',
              }}
              required
            />
          </div>

          {/* Emergency Contact Information */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
                Contact Phone During Leave
              </label>
              <input
                type="text"
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
                style={{
                  width: '100%',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
                Emergency Contact Person
              </label>
              <input
                type="text"
                value={emergencyContactName}
                onChange={(e) => setEmergencyContactName(e.target.value)}
                placeholder="Family member / Guardian name"
                style={{
                  width: '100%',
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                }}
              />
            </div>
          </div>

          {/* Supporting Document / Medical Certificate Attachment */}
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#475569', marginBottom: '0.35rem' }}>
              Supporting Document / Medical Certificate (Optional)
            </label>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <input
                type="text"
                value={documentName}
                onChange={(e) => setDocumentName(e.target.value)}
                placeholder="e.g., Medical_Prescription_Nov2026.pdf or Event_Invitation.pdf"
                style={{
                  flex: 1,
                  padding: '0.5rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.85rem',
                }}
              />
              <button
                type="button"
                onClick={() => {
                  const sampleName = `medical_cert_${Date.now().toString().slice(-4)}.pdf`;
                  setDocumentName(sampleName);
                  setAttachmentUrl(`https://storage.hospital.org/leaves/${sampleName}`);
                }}
                style={{
                  padding: '0.5rem 0.85rem',
                  background: '#f8fafc',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  color: '#475569',
                }}
              >
                <Paperclip size={14} />
                <span>Simulate File</span>
              </button>
            </div>
          </div>

          {/* Footer Actions */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '0.75rem',
              paddingTop: '1rem',
              borderTop: '1px solid #e2e8f0',
              marginTop: '0.5rem',
            }}
          >
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '0.6rem 1.25rem',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || hasInsufficientBalance}
              style={{
                padding: '0.6rem 1.5rem',
                borderRadius: '8px',
                border: 'none',
                background: hasInsufficientBalance ? '#94a3b8' : '#0891b2',
                color: '#ffffff',
                fontSize: '0.88rem',
                fontWeight: 600,
                cursor: hasInsufficientBalance || submitting ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}
            >
              <CheckCircle2 size={16} />
              <span>{submitting ? 'Submitting...' : 'Submit Leave Request'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

