/**
 * Employee Profile Modal
 * 
 * Comprehensive 8-tab employee profile inspector:
 * 1. Overview
 * 2. Personal Details
 * 3. Employment Details
 * 4. Documents (with upload, preview/download, verify/reject, delete)
 * 5. Attendance Summary & History
 * 6. Shift Assignments
 * 7. Leave History
 * 8. Payroll Summary (permission-gated)
 */

import { useState, useEffect, useCallback } from 'react';
import {
  X,
  User,
  Mail,
  Phone,
  Building2,
  Calendar,
  Briefcase,
  Award,
  Shield,
  Clock,
  ClipboardList,
  CreditCard,
  FileText,
  UploadCloud,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Download,
  Trash2,
  Lock,
  RefreshCw,
  Eye,
  FileCheck,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

const TABS = [
  { id: 'overview', label: 'Overview', icon: User },
  { id: 'personal', label: 'Personal Details', icon: Mail },
  { id: 'employment', label: 'Employment', icon: Briefcase },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'attendance', label: 'Attendance', icon: Clock },
  { id: 'shifts', label: 'Shifts', icon: Calendar },
  { id: 'leaves', label: 'Leave History', icon: ClipboardList },
  { id: 'payroll', label: 'Payroll', icon: CreditCard },
];

export default function EmployeeProfileModal({
  employeeId,
  initialTab = 'overview',
  isOpen,
  onClose,
  onEmployeeUpdated,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileData, setProfileData] = useState(null);

  // Document upload state
  const [showUploadForm, setShowUploadForm] = useState(false);
  const [uploadDocName, setUploadDocName] = useState('');
  const [uploadCategory, setUploadCategory] = useState('resume');
  const [uploadExpiry, setUploadExpiry] = useState('');
  const [uploadFile, setUploadFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  // Document verification modal state
  const [verifyingDoc, setVerifyingDoc] = useState(null);
  const [verifyStatus, setVerifyStatus] = useState('verified');
  const [verifyNotes, setVerifyNotes] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  const fetchProfile = useCallback(async () => {
    if (!employeeId) return;
    setLoading(true);
    setError('');
    try {
      const res = await hrService.getEmployeeById(employeeId);
      setProfileData(res?.data?.data || res?.data || null);
    } catch (err) {
      console.error('Failed to load employee profile:', err);
      setError(err?.response?.data?.message || 'Failed to retrieve employee profile.');
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    if (isOpen && employeeId) {
      setActiveTab(initialTab || 'overview');
      fetchProfile();
    }
  }, [isOpen, employeeId, initialTab, fetchProfile]);

  if (!isOpen) return null;

  const emp = profileData?.employee || {};
  const attendanceSummary = profileData?.attendanceSummary || { present: 0, absent: 0, late: 0, onLeave: 0, totalWorkHours: 0 };
  const recentAttendance = profileData?.recentAttendance || [];
  const leaveSummary = profileData?.leaveSummary || { pending: 0, approved: 0, rejected: 0, total: 0 };
  const recentLeaves = profileData?.recentLeaves || [];
  const assignedShifts = profileData?.assignedShifts || [];
  const salaryStructure = profileData?.salaryStructure || null;
  const recentPayslips = profileData?.recentPayslips || [];
  const documents = emp?.documents || [];

  const handleFileUploadChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setUploadError('File exceeds 10MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setUploadFile({
        name: file.name,
        size: file.size,
        type: file.type || 'application/pdf',
        dataUrl: reader.result,
      });
      setUploadError('');
    };
    reader.readAsDataURL(file);
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadDocName.trim() || !uploadFile) {
      setUploadError('Document name and file attachment are required.');
      return;
    }

    setUploading(true);
    setUploadError('');
    try {
      await hrService.uploadEmployeeDocument(employeeId, {
        documentName: uploadDocName.trim(),
        category: uploadCategory,
        fileUrl: uploadFile.dataUrl,
        originalName: uploadFile.name,
        fileSize: uploadFile.size,
        mimeType: uploadFile.type,
        expiryDate: uploadExpiry || null,
      });
      setShowUploadForm(false);
      setUploadDocName('');
      setUploadFile(null);
      setUploadExpiry('');
      await fetchProfile();
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (err) {
      setUploadError(err?.response?.data?.message || 'Failed to upload document.');
    } finally {
      setUploading(false);
    }
  };

  const handleVerifySubmit = async () => {
    if (!verifyingDoc) return;
    setActionLoading(true);
    try {
      await hrService.verifyEmployeeDocument(employeeId, verifyingDoc._id, {
        status: verifyStatus,
        notes: verifyNotes.trim(),
      });
      setVerifyingDoc(null);
      setVerifyNotes('');
      await fetchProfile();
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to verify document.');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteDocument = async (docId) => {
    if (!window.confirm('Are you sure you want to delete this document?')) return;
    try {
      await hrService.deleteEmployeeDocument(employeeId, docId);
      await fetchProfile();
      if (onEmployeeUpdated) onEmployeeUpdated();
    } catch (err) {
      alert(err?.response?.data?.message || 'Failed to delete document.');
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active':
        return { bg: '#dcfce7', text: '#16a34a' };
      case 'on_probation':
        return { bg: '#fef3c7', text: '#b45309' };
      case 'on_notice':
        return { bg: '#ffedd5', text: '#c2410c' };
      case 'inactive':
      case 'suspended':
      case 'resigned':
      case 'terminated':
        return { bg: '#fee2e2', text: '#dc2626' };
      default:
        return { bg: '#f1f5f9', text: '#475569' };
    }
  };

  const statusStyle = getStatusColor(emp?.status);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.6)',
        backdropFilter: 'blur(4px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          width: '100%',
          maxWidth: '1000px',
          height: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          overflow: 'hidden',
          border: '1px solid #e2e8f0',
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                background: '#0891b2',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 700,
                fontSize: '1.2rem',
              }}
            >
              {emp?.firstName ? emp.firstName[0].toUpperCase() : 'E'}
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>
                  {emp?.firstName} {emp?.middleName ? `${emp.middleName} ` : ''}{emp?.lastName}
                </h3>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    padding: '0.2rem 0.55rem',
                    borderRadius: '6px',
                    background: statusStyle.bg,
                    color: statusStyle.text,
                    textTransform: 'capitalize',
                  }}
                >
                  {emp?.status?.replace('_', ' ') || 'Active'}
                </span>
              </div>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                <span style={{ fontWeight: 600, color: '#0891b2' }}>{emp?.employeeId}</span> • {emp?.designation || 'Staff Member'} • {emp?.department || 'General Medicine'} • {emp?.hospitalBranch || 'MAIN-01'}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              color: '#64748b',
              padding: '0.4rem',
              borderRadius: '8px',
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Tab Navigation */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #e2e8f0',
            background: '#ffffff',
            padding: '0 1rem',
            overflowX: 'auto',
          }}
        >
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.85rem 1rem',
                  fontSize: '0.85rem',
                  fontWeight: isActive ? 600 : 500,
                  color: isActive ? '#0891b2' : '#64748b',
                  borderBottom: isActive ? '2px solid #0891b2' : '2px solid transparent',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                }}
              >
                <Icon size={16} />
                <span>{tab.label}</span>
                {tab.id === 'documents' && documents.length > 0 && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      background: '#f1f5f9',
                      padding: '0.1rem 0.4rem',
                      borderRadius: '999px',
                      color: '#475569',
                    }}
                  >
                    {documents.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Body Content */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', background: '#f8fafc' }}>
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 0', color: '#64748b' }}>
              <RefreshCw className="animate-spin" size={28} style={{ margin: '0 auto 0.75rem auto', color: '#0891b2' }} />
              <p style={{ margin: 0, fontSize: '0.9rem' }}>Loading employee details...</p>
            </div>
          ) : error ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#b91c1c', background: '#fef2f2', borderRadius: '10px' }}>
              <AlertCircle size={32} style={{ margin: '0 auto 0.5rem auto' }} />
              <p style={{ margin: '0 0 0.5rem 0', fontWeight: 600 }}>{error}</p>
              <button
                onClick={fetchProfile}
                style={{
                  background: '#0891b2',
                  color: '#ffffff',
                  border: 'none',
                  padding: '0.4rem 0.8rem',
                  borderRadius: '6px',
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                }}
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Top Quick Stats Grid */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Attendance Rate</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.4rem', color: '#0f172a' }}>
                        {attendanceSummary.present > 0
                          ? `${Math.round((attendanceSummary.present / (attendanceSummary.present + attendanceSummary.absent || 1)) * 100)}%`
                          : '100%'}
                      </h4>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#16a34a' }}>
                        {attendanceSummary.present} days present recorded
                      </p>
                    </div>

                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Leave Requests</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.4rem', color: '#0f172a' }}>
                        {leaveSummary.total}
                      </h4>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                        {leaveSummary.approved} approved • {leaveSummary.pending} pending
                      </p>
                    </div>

                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Assigned Shifts</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.4rem', color: '#0f172a' }}>
                        {assignedShifts.length}
                      </h4>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#0891b2' }}>
                        Active shift rotations
                      </p>
                    </div>

                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', fontWeight: 600 }}>Documents On File</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.4rem', color: '#0f172a' }}>
                        {documents.length}
                      </h4>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: '#64748b' }}>
                        {documents.filter((d) => d.verificationStatus === 'verified').length} verified
                      </p>
                    </div>
                  </div>

                  {/* Summary Details Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                    <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Employment Summary
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Designation:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.designation || 'Staff'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>System Role:</span>
                          <span style={{ background: '#f1f5f9', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>{emp?.roleName}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Department:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.department}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Employment Type:</span>
                          <strong style={{ color: '#0f172a', textTransform: 'capitalize' }}>{emp?.employmentType?.replace('_', ' ') || 'Full Time'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Joining Date:</span>
                          <strong style={{ color: '#0f172a' }}>
                            {emp?.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : (emp?.createdAt ? new Date(emp.createdAt).toLocaleDateString() : '—')}
                          </strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Reporting Manager:</span>
                          <strong style={{ color: '#0f172a' }}>
                            {emp?.reportingManager ? `${emp.reportingManager.firstName} ${emp.reportingManager.lastName}` : 'Direct Administration'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Contact & Emergency Information
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', fontSize: '0.85rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Official Email:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.email}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Phone:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.phone || '—'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Emergency Contact:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.name || '—'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Relationship:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.relationship || emp?.emergencyContact?.relation || '—'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Emergency Phone:</span>
                          <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.phone || '—'}</strong>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span style={{ color: '#64748b' }}>Current City/State:</span>
                          <strong style={{ color: '#0f172a' }}>
                            {emp?.address?.city || '—'}, {emp?.address?.state || '—'}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Status Timeline */}
                  {Array.isArray(emp?.statusHistory) && emp.statusHistory.length > 0 && (
                    <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Employment Status Audit History
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {emp.statusHistory.map((sh, idx) => (
                          <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.85rem', paddingBottom: '0.6rem', borderBottom: idx < emp.statusHistory.length - 1 ? '1px solid #f1f5f9' : 'none' }}>
                            <div>
                              <span style={{ fontWeight: 600, color: '#0f172a', textTransform: 'capitalize' }}>
                                Status changed to {sh.status?.replace('_', ' ')}
                              </span>
                              {sh.reason && <div style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '0.1rem' }}>Reason: {sh.reason}</div>}
                            </div>
                            <div style={{ textAlign: 'right', fontSize: '0.75rem', color: '#64748b' }}>
                              <div>{new Date(sh.changedAt || sh.effectiveDate).toLocaleDateString()}</div>
                              <div>by {sh.changerName || 'HR Admin'}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: PERSONAL DETAILS */}
              {activeTab === 'personal' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ background: '#ffffff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <h4 style={{ margin: '0 0 1.25rem 0', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      Personal Identity & Demographics
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', fontSize: '0.85rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Date of Birth:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.dateOfBirth ? new Date(emp.dateOfBirth).toLocaleDateString() : '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Gender:</span>
                        <strong style={{ color: '#0f172a', textTransform: 'capitalize' }}>{emp?.gender || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Blood Group:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.bloodGroup || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Marital Status:</span>
                        <strong style={{ color: '#0f172a', textTransform: 'capitalize' }}>{emp?.maritalStatus || 'Single'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Personal Email:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.email}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Personal Contact Number:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.phone || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Alternate Contact Number:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.alternatePhone || '—'}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Address Section */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
                    <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Current Residential Address
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', lineHeight: 1.6 }}>
                        {emp?.address?.street || 'No street provided'}
                        {emp?.address?.line2 && <><br />{emp.address.line2}</>}
                        <br />
                        {emp?.address?.city || ''} {emp?.address?.state ? `, ${emp.address.state}` : ''} {emp?.address?.postalCode || ''}
                        <br />
                        {emp?.address?.country || 'USA'}
                      </p>
                    </div>

                    <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                      <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                        Permanent Address
                      </h4>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', lineHeight: 1.6 }}>
                        {emp?.permanentAddress?.street || emp?.address?.street || 'Same as current address'}
                        {emp?.permanentAddress?.line2 && <><br />{emp.permanentAddress.line2}</>}
                        <br />
                        {emp?.permanentAddress?.city || emp?.address?.city || ''} {emp?.permanentAddress?.state ? `, ${emp.permanentAddress.state}` : ''} {emp?.permanentAddress?.postalCode || ''}
                        <br />
                        {emp?.permanentAddress?.country || emp?.address?.country || 'USA'}
                      </p>
                    </div>
                  </div>

                  {/* Emergency Contact */}
                  <div style={{ background: '#ffffff', padding: '1.25rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Emergency Contact Verification
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', fontSize: '0.85rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Contact Name:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.name || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Relationship:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.relationship || emp?.emergencyContact?.relation || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Primary Phone:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.phone || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Alternate Phone:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.emergencyContact?.alternatePhone || '—'}</strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: EMPLOYMENT & QUALIFICATIONS */}
              {activeTab === 'employment' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ background: '#ffffff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <h4 style={{ margin: '0 0 1.25rem 0', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      Hospital Position & Role Assignment
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', fontSize: '0.85rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Employee ID:</span>
                        <strong style={{ color: '#0891b2' }}>{emp?.employeeId}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Designation:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.designation || 'Staff'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>System Role:</span>
                        <span style={{ background: '#f1f5f9', padding: '0.15rem 0.5rem', borderRadius: '4px', fontWeight: 600 }}>{emp?.roleName}</span>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Department:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.department}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Assigned Branch:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.hospitalBranch || 'MAIN-01'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Employment Type:</span>
                        <strong style={{ color: '#0f172a', textTransform: 'capitalize' }}>{emp?.employmentType?.replace('_', ' ') || 'Full Time'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Date of Joining:</span>
                        <strong style={{ color: '#0f172a' }}>
                          {emp?.joiningDate ? new Date(emp.joiningDate).toLocaleDateString() : '—'}
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Probation End Date:</span>
                        <strong style={{ color: '#0f172a' }}>
                          {emp?.probationEndDate ? new Date(emp.probationEndDate).toLocaleDateString() : 'Completed / None'}
                        </strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Notice Period:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.noticePeriodDays || 30} Days</strong>
                      </div>
                    </div>
                  </div>

                  <div style={{ background: '#ffffff', padding: '1.5rem', borderRadius: '12px', border: '1px solid #e2e8f0' }}>
                    <h4 style={{ margin: '0 0 1.25rem 0', fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                      Qualifications & Medical / Professional Credentials
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', fontSize: '0.85rem' }}>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Highest Qualification:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.highestQualification || emp?.qualification || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Clinical Specialization:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.specialization || 'General / Non-Clinical'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Years of Experience:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.yearsOfExperience || 0} Years</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Previous Organization:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.previousOrganization || '—'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>Medical License / Reg No:</span>
                        <strong style={{ color: '#0f172a' }}>{emp?.licenseNumber || 'N/A'}</strong>
                      </div>
                      <div>
                        <span style={{ color: '#64748b', display: 'block' }}>License Expiry Date:</span>
                        <strong style={{ color: '#0f172a' }}>
                          {emp?.licenseExpiryDate ? new Date(emp.licenseExpiryDate).toLocaleDateString() : 'N/A'}
                        </strong>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: DOCUMENTS */}
              {activeTab === 'documents' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                        Employee Credentials & Verification Documents
                      </h4>
                      <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: '#64748b' }}>
                        Manage resumes, ID proofs, professional licenses, educational degrees, and employment agreements.
                      </p>
                    </div>

                    <button
                      onClick={() => setShowUploadForm(!showUploadForm)}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        background: '#0891b2',
                        color: '#ffffff',
                        border: 'none',
                        borderRadius: '8px',
                        padding: '0.5rem 0.9rem',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      <UploadCloud size={16} />
                      <span>{showUploadForm ? 'Cancel Upload' : 'Upload Document'}</span>
                    </button>
                  </div>

                  {/* Upload Form */}
                  {showUploadForm && (
                    <form
                      onSubmit={handleUploadSubmit}
                      style={{
                        background: '#ffffff',
                        border: '1px solid #0891b2',
                        borderRadius: '12px',
                        padding: '1.25rem',
                        boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.05)',
                      }}
                    >
                      <h5 style={{ margin: '0 0 1rem 0', fontSize: '0.9rem', fontWeight: 700, color: '#0f172a' }}>
                        Upload New Employee Document
                      </h5>

                      {uploadError && (
                        <div style={{ background: '#fee2e2', color: '#b91c1c', padding: '0.5rem 0.75rem', borderRadius: '6px', fontSize: '0.8rem', marginBottom: '0.75rem' }}>
                          {uploadError}
                        </div>
                      )}

                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem', marginBottom: '1rem' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Document Title *</label>
                          <input
                            type="text"
                            placeholder="e.g. Medical License Certificate"
                            value={uploadDocName}
                            onChange={(e) => setUploadDocName(e.target.value)}
                            required
                            style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                          />
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Category *</label>
                          <select
                            value={uploadCategory}
                            onChange={(e) => setUploadCategory(e.target.value)}
                            style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                          >
                            <option value="resume">Resume / CV</option>
                            <option value="id_proof">Government ID Proof</option>
                            <option value="address_proof">Address Proof</option>
                            <option value="qualification_cert">Educational Certificate</option>
                            <option value="experience_cert">Experience Certificate</option>
                            <option value="license">Medical / Professional License</option>
                            <option value="agreement">Employment Agreement</option>
                            <option value="other">Other Document</option>
                          </select>
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Expiry Date (if applicable)</label>
                          <input
                            type="date"
                            value={uploadExpiry}
                            onChange={(e) => setUploadExpiry(e.target.value)}
                            style={{ width: '100%', padding: '0.45rem 0.65rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                          />
                        </div>

                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: '#475569', marginBottom: '0.3rem' }}>Select File (PDF, PNG, JPG, Word - max 10MB) *</label>
                          <input
                            type="file"
                            onChange={handleFileUploadChange}
                            accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                            required
                            style={{ fontSize: '0.8rem', width: '100%' }}
                          />
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                        <button
                          type="button"
                          onClick={() => setShowUploadForm(false)}
                          style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.45rem 0.85rem', fontSize: '0.8rem', cursor: 'pointer' }}
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={uploading}
                          style={{ background: '#0891b2', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '0.45rem 0.95rem', fontSize: '0.8rem', fontWeight: 600, cursor: uploading ? 'not-allowed' : 'pointer' }}
                        >
                          {uploading ? 'Uploading...' : 'Upload & Save'}
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Documents List */}
                  {documents.length > 0 ? (
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
                      {documents.map((doc) => {
                        const isExpired = doc.expiryDate && new Date(doc.expiryDate) < new Date();
                        const vStatus = doc.verificationStatus || 'pending';
                        return (
                          <div
                            key={doc._id}
                            style={{
                              background: '#ffffff',
                              borderRadius: '10px',
                              border: '1px solid #e2e8f0',
                              padding: '1rem',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'space-between',
                            }}
                          >
                            <div>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.4rem' }}>
                                <span style={{ fontSize: '0.7rem', fontWeight: 700, background: '#f1f5f9', color: '#475569', padding: '0.15rem 0.5rem', borderRadius: '4px', textTransform: 'uppercase' }}>
                                  {doc.category || doc.documentType || 'Document'}
                                </span>
                                <span
                                  style={{
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    padding: '0.15rem 0.5rem',
                                    borderRadius: '4px',
                                    background: vStatus === 'verified' ? '#dcfce7' : vStatus === 'rejected' ? '#fee2e2' : '#fef3c7',
                                    color: vStatus === 'verified' ? '#16a34a' : vStatus === 'rejected' ? '#dc2626' : '#b45309',
                                    textTransform: 'capitalize',
                                  }}
                                >
                                  {vStatus}
                                </span>
                              </div>

                              <h5 style={{ margin: '0 0 0.35rem 0', fontSize: '0.95rem', color: '#0f172a', fontWeight: 600 }}>
                                {doc.documentName}
                              </h5>

                              <div style={{ fontSize: '0.75rem', color: '#64748b', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                <span>Uploaded: {doc.uploadDate ? new Date(doc.uploadDate).toLocaleDateString() : '—'}</span>
                                {doc.expiryDate && (
                                  <span style={{ color: isExpired ? '#dc2626' : '#64748b', fontWeight: isExpired ? 600 : 400 }}>
                                    Expiry: {new Date(doc.expiryDate).toLocaleDateString()} {isExpired ? '(EXPIRED)' : ''}
                                  </span>
                                )}
                                {doc.verifiedBy && <span>Verified By: {doc.verifierName || 'HR Officer'}</span>}
                                {doc.verificationNotes && <span style={{ fontStyle: 'italic' }}>Notes: {doc.verificationNotes}</span>}
                              </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.4rem', marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px solid #f1f5f9' }}>
                              {doc.fileUrl && (
                                <a
                                  href={doc.fileUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={doc.originalName || doc.documentName}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem',
                                    background: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderRadius: '6px',
                                    padding: '0.3rem 0.6rem',
                                    fontSize: '0.75rem',
                                    color: '#0891b2',
                                    textDecoration: 'none',
                                    cursor: 'pointer',
                                  }}
                                >
                                  <Download size={13} />
                                  <span>View</span>
                                </a>
                              )}

                              <button
                                onClick={() => {
                                  setVerifyingDoc(doc);
                                  setVerifyStatus(doc.verificationStatus === 'verified' ? 'verified' : 'verified');
                                  setVerifyNotes(doc.verificationNotes || '');
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  background: '#f8fafc',
                                  border: '1px solid #cbd5e1',
                                  borderRadius: '6px',
                                  padding: '0.3rem 0.6rem',
                                  fontSize: '0.75rem',
                                  color: '#334155',
                                  cursor: 'pointer',
                                }}
                              >
                                <FileCheck size={13} />
                                <span>Review</span>
                              </button>

                              <button
                                onClick={() => handleDeleteDocument(doc._id)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.25rem',
                                  background: '#fee2e2',
                                  border: 'none',
                                  borderRadius: '6px',
                                  padding: '0.3rem 0.5rem',
                                  fontSize: '0.75rem',
                                  color: '#dc2626',
                                  cursor: 'pointer',
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div style={{ background: '#ffffff', borderRadius: '12px', padding: '3rem', textAlign: 'center', color: '#94a3b8', border: '1px solid #e2e8f0' }}>
                      <FileText size={36} style={{ margin: '0 auto 0.5rem auto', color: '#cbd5e1' }} />
                      <p style={{ margin: 0, fontWeight: 500, color: '#475569' }}>No documents uploaded yet</p>
                      <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem' }}>Upload resumes, ID proofs, or licenses using the button above.</p>
                    </div>
                  )}

                  {/* Document Verification Modal */}
                  {verifyingDoc && (
                    <div
                      style={{
                        position: 'fixed',
                        inset: 0,
                        backgroundColor: 'rgba(0,0,0,0.5)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 1100,
                      }}
                    >
                      <div
                        style={{
                          background: '#ffffff',
                          borderRadius: '12px',
                          padding: '1.5rem',
                          width: '100%',
                          maxWidth: '440px',
                          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
                        }}
                      >
                        <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1rem', color: '#0f172a' }}>
                          Review & Verify Document
                        </h4>
                        <p style={{ margin: '0 0 1rem 0', fontSize: '0.85rem', color: '#64748b' }}>
                          {verifyingDoc.documentName} ({verifyingDoc.category || 'document'})
                        </p>

                        <div style={{ marginBottom: '1rem' }}>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                            Verification Status
                          </label>
                          <select
                            value={verifyStatus}
                            onChange={(e) => setVerifyStatus(e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
                          >
                            <option value="verified">Verified (Approved)</option>
                            <option value="rejected">Rejected (Insufficient / Invalid)</option>
                          </select>
                        </div>

                        <div style={{ marginBottom: '1.25rem' }}>
                          <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                            Reviewer Remarks / Notes
                          </label>
                          <textarea
                            rows={3}
                            placeholder="Add verification notes or reason if rejected..."
                            value={verifyNotes}
                            onChange={(e) => setVerifyNotes(e.target.value)}
                            style={{ width: '100%', padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                          />
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => setVerifyingDoc(null)}
                            style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '0.45rem 0.85rem', fontSize: '0.85rem', cursor: 'pointer' }}
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={actionLoading}
                            onClick={handleVerifySubmit}
                            style={{ background: '#0891b2', color: '#ffffff', border: 'none', borderRadius: '6px', padding: '0.45rem 0.95rem', fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}
                          >
                            {actionLoading ? 'Saving...' : 'Confirm Verification'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: ATTENDANCE */}
              {activeTab === 'attendance' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Present Days</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#16a34a' }}>{attendanceSummary.present}</h4>
                    </div>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Absent Days</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#dc2626' }}>{attendanceSummary.absent}</h4>
                    </div>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Late Check-Ins</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#b45309' }}>{attendanceSummary.late}</h4>
                    </div>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Total Hours Logged</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#0891b2' }}>{attendanceSummary.totalWorkHours} hrs</h4>
                    </div>
                  </div>

                  <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                    <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Recent Attendance Records
                    </h4>
                    {recentAttendance.length > 0 ? (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Date</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Shift</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Check In</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Check Out</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Hours</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {recentAttendance.map((att) => (
                              <tr key={att._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>{att.dateStr || new Date(att.date).toLocaleDateString()}</td>
                                <td style={{ padding: '0.6rem 0.75rem', color: '#64748b' }}>{att.shiftName || 'Standard'}</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>{att.checkIn ? new Date(att.checkIn).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>{att.checkOut ? new Date(att.checkOut).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
                                <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>{att.workingHours || 0} hrs</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>
                                  <span
                                    style={{
                                      padding: '0.15rem 0.5rem',
                                      borderRadius: '4px',
                                      fontSize: '0.75rem',
                                      fontWeight: 600,
                                      background: att.status === 'present' ? '#dcfce7' : att.status === 'late' ? '#fef3c7' : '#fee2e2',
                                      color: att.status === 'present' ? '#16a34a' : att.status === 'late' ? '#b45309' : '#dc2626',
                                      textTransform: 'capitalize',
                                    }}
                                  >
                                    {att.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.85rem', textAlign: 'center', padding: '2rem 0' }}>
                        No attendance records logged for this employee.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 6: SHIFTS */}
              {activeTab === 'shifts' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                    <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Current Shift Rosters & Assignments
                    </h4>
                    {assignedShifts.length > 0 ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                        {assignedShifts.map((shift) => (
                          <div
                            key={shift._id}
                            style={{
                              background: '#f8fafc',
                              border: `1px solid ${shift.color || '#cbd5e1'}`,
                              borderRadius: '10px',
                              padding: '1rem',
                              borderLeftWidth: '5px',
                            }}
                          >
                            <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>{shift.code}</span>
                            <h5 style={{ margin: '0.2rem 0 0.5rem 0', fontSize: '1rem', color: '#0f172a' }}>{shift.name}</h5>
                            <div style={{ fontSize: '0.85rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                              <div><strong>Department:</strong> {shift.department}</div>
                              <div><strong>Working Hours:</strong> {shift.startTime} – {shift.endTime}</div>
                              <div><strong>Required Staff:</strong> {shift.requiredStaffCount} members</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ textAlign: 'center', padding: '3rem 0', color: '#94a3b8' }}>
                        <Calendar size={36} style={{ margin: '0 auto 0.5rem auto', color: '#cbd5e1' }} />
                        <p style={{ margin: 0, fontWeight: 500, color: '#475569' }}>No shift roster currently assigned</p>
                        <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8rem' }}>Assign this employee to shifts via Shift Rosters tab.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 7: LEAVE HISTORY */}
              {activeTab === 'leaves' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Pending Requests</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#b45309' }}>{leaveSummary.pending}</h4>
                    </div>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Approved Leaves</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#16a34a' }}>{leaveSummary.approved}</h4>
                    </div>
                    <div style={{ background: '#ffffff', padding: '1rem', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                      <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Rejected Leaves</span>
                      <h4 style={{ margin: '0.4rem 0 0 0', fontSize: '1.3rem', color: '#dc2626' }}>{leaveSummary.rejected}</h4>
                    </div>
                  </div>

                  <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                    <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                      Leave Applications History
                    </h4>
                    {recentLeaves.length > 0 ? (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Leave ID</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Type</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Start Date</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>End Date</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Days</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Reason</th>
                              <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {recentLeaves.map((lv) => (
                              <tr key={lv._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: '#0891b2' }}>{lv.leaveId || 'LV'}</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>{lv.leaveType}</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>{new Date(lv.startDate).toLocaleDateString()}</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>{new Date(lv.endDate).toLocaleDateString()}</td>
                                <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>{lv.daysCount || 1}</td>
                                <td style={{ padding: '0.6rem 0.75rem', color: '#64748b', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{lv.reason}</td>
                                <td style={{ padding: '0.6rem 0.75rem' }}>
                                  <span
                                    style={{
                                      padding: '0.15rem 0.5rem',
                                      borderRadius: '4px',
                                      fontSize: '0.75rem',
                                      fontWeight: 600,
                                      background: lv.status === 'Approved' ? '#dcfce7' : lv.status === 'Rejected' ? '#fee2e2' : '#fef3c7',
                                      color: lv.status === 'Approved' ? '#16a34a' : lv.status === 'Rejected' ? '#dc2626' : '#b45309',
                                    }}
                                  >
                                    {lv.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.85rem', textAlign: 'center', padding: '2rem 0' }}>
                        No leave history on record.
                      </p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 8: PAYROLL & COMPENSATION */}
              {activeTab === 'payroll' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {salaryStructure ? (
                    <>
                      <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.5rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                          <h4 style={{ margin: 0, fontSize: '1rem', fontWeight: 700, color: '#0f172a' }}>
                            Configured Salary & Compensation Structure
                          </h4>
                          <span style={{ background: '#dcfce7', color: '#16a34a', fontSize: '0.75rem', fontWeight: 600, padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                            Active Structure
                          </span>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', fontSize: '0.85rem' }}>
                          <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                            <span style={{ color: '#64748b', display: 'block' }}>Base Salary:</span>
                            <strong style={{ fontSize: '1.1rem', color: '#0f172a' }}>${salaryStructure.baseSalary || 0}</strong>
                          </div>
                          <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                            <span style={{ color: '#64748b', display: 'block' }}>Total Allowances:</span>
                            <strong style={{ fontSize: '1.1rem', color: '#16a34a' }}>+${salaryStructure.totalAllowances || 0}</strong>
                          </div>
                          <div style={{ background: '#f8fafc', padding: '0.75rem', borderRadius: '8px' }}>
                            <span style={{ color: '#64748b', display: 'block' }}>Total Deductions:</span>
                            <strong style={{ fontSize: '1.1rem', color: '#dc2626' }}>-${salaryStructure.totalDeductions || 0}</strong>
                          </div>
                          <div style={{ background: '#ecfeff', padding: '0.75rem', borderRadius: '8px', border: '1px solid #0891b2' }}>
                            <span style={{ color: '#0891b2', display: 'block', fontWeight: 600 }}>Calculated Net Salary:</span>
                            <strong style={{ fontSize: '1.25rem', color: '#0891b2' }}>${salaryStructure.netSalary || 0}</strong>
                          </div>
                        </div>
                      </div>

                      {/* Recent Payslips */}
                      <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '1.25rem' }}>
                        <h4 style={{ margin: '0 0 1rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                          Recent Payslips & Disbursements
                        </h4>
                        {recentPayslips.length > 0 ? (
                          <div style={{ overflowX: 'auto' }}>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                              <thead>
                                <tr style={{ borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left' }}>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Voucher ID</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Period</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Gross Salary</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Deductions</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Net Disbursed</th>
                                  <th style={{ padding: '0.6rem 0.75rem' }}>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {recentPayslips.map((ps) => (
                                  <tr key={ps._id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 600, color: '#0891b2' }}>{ps.payslipId || 'PS'}</td>
                                    <td style={{ padding: '0.6rem 0.75rem' }}>{ps.periodName || ps.period}</td>
                                    <td style={{ padding: '0.6rem 0.75rem' }}>${ps.grossSalary}</td>
                                    <td style={{ padding: '0.6rem 0.75rem', color: '#dc2626' }}>-${ps.totalDeductions}</td>
                                    <td style={{ padding: '0.6rem 0.75rem', fontWeight: 700, color: '#16a34a' }}>${ps.netSalary}</td>
                                    <td style={{ padding: '0.6rem 0.75rem' }}>
                                      <span style={{ padding: '0.15rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem', fontWeight: 600, background: '#dcfce7', color: '#16a34a' }}>
                                        {ps.status || 'Paid'}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p style={{ margin: 0, color: '#94a3b8', fontSize: '0.85rem', textAlign: 'center', padding: '1.5rem 0' }}>
                            No generated payslip vouchers for this employee yet.
                          </p>
                        )}
                      </div>
                    </>
                  ) : (
                    <div style={{ background: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', padding: '3rem', textAlign: 'center' }}>
                      <Lock size={36} style={{ margin: '0 auto 0.75rem auto', color: '#0891b2' }} />
                      <h4 style={{ margin: '0 0 0.25rem 0', color: '#0f172a' }}>Confidential Compensation Details</h4>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                        Salary structures and payslip vouchers are restricted to authorized HR Officers and Payroll Administrators.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            background: '#ffffff',
          }}
        >
          <button
            onClick={onClose}
            style={{
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '0.5rem 1.25rem',
              fontSize: '0.85rem',
              fontWeight: 600,
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            Close Profile
          </button>
        </div>
      </div>
    </div>
  );
}

