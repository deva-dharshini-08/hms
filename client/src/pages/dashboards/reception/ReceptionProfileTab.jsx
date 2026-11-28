/**
 * Reception & Front Desk – My Profile Master Component
 * 
 * Production-ready personnel profile workspace:
 * 1. Personal Information (Edit permitted fields, DOB, Gender, Blood Group, Emergency Contact)
 * 2. Professional Information (Read-only employee ID, designation, department, branch, role, station)
 * 3. Contact Information (Official email, verified badges, phone, residential address)
 * 4. Employee Documents (View/download, secure upload, delete, verification status)
 * 5. Attendance & Work Information (Shift schedule, working hours, leave balances, leave history)
 * 6. Account Security (Change password, strength verification, active sessions, revoke other sessions)
 * 7. Notification Preferences (Channel switches, event category subscriptions)
 * 8. Account Activity & Audit Log (Real-time immutable audit trail from MongoDB AuditLog)
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  User,
  Briefcase,
  Phone,
  FileText,
  Calendar,
  ShieldCheck,
  Bell,
  Clock,
  Camera,
  Trash2,
  Upload,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
  Download,
  Building,
  MapPin,
  ExternalLink,
  Info,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import './ReceptionProfileTab.css';

export default function ReceptionProfileTab({ user, onNavigateTab }) {
  // ─── State ────────────────────────────────────────────────────────
  const [activeSubTab, setActiveSubTab] = useState('personal');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error' | 'info', text: '' }

  // Profile Data
  const [profile, setProfile] = useState({
    id: '',
    _id: '',
    firstName: user?.firstName || '',
    middleName: '',
    lastName: user?.lastName || '',
    fullName: '',
    email: user?.email || 'reception@hms.com',
    phone: user?.phone || '',
    alternatePhone: '',
    dateOfBirth: null,
    gender: 'prefer_not_to_say',
    bloodGroup: 'Unknown',
    profileImage: '',
    address: {
      street: '',
      line2: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'USA',
    },
    emergencyContact: {
      name: '',
      relation: '',
      phone: '',
      alternatePhone: '',
    },
    identification: {
      type: 'National ID',
      number: '',
      maskedNumber: 'Not Provided',
    },
    employeeId: 'REC-63DE',
    designation: 'Front Desk Operations Specialist',
    department: 'Reception & Front Desk',
    hospitalBranch: 'MAIN-01',
    branchCode: 'MAIN-01',
    deskLocation: 'Main Atrium - Desk 1',
    shift: 'Morning (08:00 AM - 04:00 PM)',
    workingHours: { start: '08:00 AM', end: '04:00 PM' },
    employmentType: 'Full-Time Staff',
    employmentStatus: 'Active • In Good Standing',
    reportingManager: 'Director of Patient Access & Hospitality',
    roleName: 'RECEPTIONIST',
    status: 'active',
    isEmailVerified: true,
    lastLogin: null,
    activeSessionsCount: 1,
    createdAt: null,
    completionPercentage: 70,
    documents: [],
    preferences: {},
  });

  // Edit Mode Toggles
  const [isEditingPersonal, setIsEditingPersonal] = useState(false);
  const [isEditingContact, setIsEditingContact] = useState(false);

  // Form States for Personal & Contact
  const [personalForm, setPersonalForm] = useState({});
  const [contactForm, setContactForm] = useState({});

  // Password Form State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);

  // Document Upload Form
  const [docUploadForm, setDocUploadForm] = useState({
    documentName: '',
    documentType: 'Identity Document',
    file: null,
  });

  // Work Summary & Leaves
  const [workSummary, setWorkSummary] = useState({
    dutyDetails: {
      status: 'Present - On Duty',
      checkInTime: '08:00 AM',
      checkOutTime: '04:00 PM',
      assignedShift: 'Morning Shift (08:00 AM - 04:00 PM)',
      deskLocation: 'Main Atrium - Desk 1',
      workingHours: { start: '08:00 AM', end: '04:00 PM' },
      attendanceNotice: 'Biometric timeclock attendance records are centrally managed by Hospital HR & Workforce Management system.',
    },
    leaveEntitlements: {
      casualLeave: 12,
      sickLeave: 10,
      annualLeave: 15,
      emergencyLeave: 5,
      studyLeave: 7,
    },
    recentLeaves: [],
  });
  const [loadingWorkSummary, setLoadingWorkSummary] = useState(false);

  // Activity / Audit Logs
  const [activityLogs, setActivityLogs] = useState([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  // Notification Preferences Form
  const [prefsForm, setPrefsForm] = useState({
    inApp: true,
    email: true,
    sms: false,
    push: false,
    appointments: true,
    registration: true,
    checkInOut: true,
    queue: true,
    admission: true,
    billing: true,
    laboratory: true,
    radiology: true,
    system: true,
  });
  const [savingPrefs, setSavingPrefs] = useState(false);

  // File Input Refs
  const photoInputRef = useRef(null);
  const docFileInputRef = useRef(null);

  // ─── 1. Load Profile ───────────────────────────────────────────────
  const fetchProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await receptionService.getProfile();
      const p = res?.data?.data?.profile || res?.data?.profile || {};
      setProfile((prev) => ({ ...prev, ...p }));
      setPersonalForm({
        firstName: p.firstName || '',
        middleName: p.middleName || '',
        lastName: p.lastName || '',
        dateOfBirth: p.dateOfBirth ? p.dateOfBirth.split('T')[0] : '',
        gender: p.gender || 'prefer_not_to_say',
        bloodGroup: p.bloodGroup || 'Unknown',
        identificationType: p.identification?.type || 'National ID',
        identificationNumber: p.identification?.number || '',
      });
      setContactForm({
        phone: p.phone || '',
        alternatePhone: p.alternatePhone || '',
        street: p.address?.street || '',
        line2: p.address?.line2 || '',
        city: p.address?.city || '',
        state: p.address?.state || '',
        postalCode: p.address?.postalCode || '',
        country: p.address?.country || 'USA',
        emergencyName: p.emergencyContact?.name || '',
        emergencyRelation: p.emergencyContact?.relation || '',
        emergencyPhone: p.emergencyContact?.phone || '',
        emergencyAltPhone: p.emergencyContact?.alternatePhone || '',
      });
      if (p.preferences) {
        setPrefsForm((prev) => ({ ...prev, ...p.preferences }));
      }
    } catch (err) {
      console.warn('Could not load profile from backend:', err);
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to load profile data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // ─── 2. Load Work Summary ──────────────────────────────────────────
  const fetchWorkSummary = useCallback(async () => {
    setLoadingWorkSummary(true);
    try {
      const res = await receptionService.getWorkSummary();
      const ws = res?.data?.data || res?.data || {};
      if (ws.dutyDetails || ws.leaveEntitlements) {
        setWorkSummary((prev) => ({
          ...prev,
          dutyDetails: ws.dutyDetails || prev.dutyDetails,
          leaveEntitlements: ws.leaveEntitlements || prev.leaveEntitlements,
          recentLeaves: ws.recentLeaves || [],
        }));
      }
    } catch (err) {
      console.warn('Could not load work summary:', err);
    } finally {
      setLoadingWorkSummary(false);
    }
  }, []);

  // ─── 3. Load Activity Logs ─────────────────────────────────────────
  const fetchActivityLogs = useCallback(async () => {
    setLoadingActivity(true);
    try {
      const res = await receptionService.getProfileActivity();
      const acts = res?.data?.data?.activity || res?.data?.activity || [];
      setActivityLogs(acts);
    } catch (err) {
      console.warn('Could not load activity logs:', err);
    } finally {
      setLoadingActivity(false);
    }
  }, []);

  // Initial load
  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Fetch contextual sub-tab data when switched
  useEffect(() => {
    if (activeSubTab === 'work') {
      fetchWorkSummary();
    } else if (activeSubTab === 'activity') {
      fetchActivityLogs();
    }
  }, [activeSubTab, fetchWorkSummary, fetchActivityLogs]);

  // ─── 4. Profile Photo Upload & Delete ──────────────────────────────
  const handlePhotoSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Image file size exceeds 5MB limit. Please choose a smaller image.' });
      return;
    }

    const formData = new FormData();
    formData.append('photo', file);

    setUploadingPhoto(true);
    setFeedback(null);
    try {
      const res = await receptionService.uploadProfilePhoto(formData);
      const newUrl = res?.data?.data?.profileImage || res?.data?.profileImage;
      setProfile((prev) => ({ ...prev, profileImage: newUrl }));
      setFeedback({ type: 'success', text: 'Profile photo updated successfully!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to upload photo.',
      });
    } finally {
      setUploadingPhoto(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleDeletePhoto = async () => {
    if (!window.confirm('Are you sure you want to remove your profile photo and restore the default avatar?')) {
      return;
    }
    setUploadingPhoto(true);
    setFeedback(null);
    try {
      await receptionService.deleteProfilePhoto();
      setProfile((prev) => ({ ...prev, profileImage: '' }));
      setFeedback({ type: 'success', text: 'Profile photo removed. Default initials avatar restored.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to remove photo.',
      });
    } finally {
      setUploadingPhoto(false);
    }
  };

  // ─── 5. Save Personal Information ──────────────────────────────────
  const handleSavePersonal = async (e) => {
    e.preventDefault();
    if (!personalForm.firstName?.trim()) {
      setFeedback({ type: 'error', text: 'First name is required.' });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        firstName: personalForm.firstName.trim(),
        middleName: personalForm.middleName?.trim() || '',
        lastName: personalForm.lastName?.trim() || '',
        dateOfBirth: personalForm.dateOfBirth || null,
        gender: personalForm.gender || 'prefer_not_to_say',
        bloodGroup: personalForm.bloodGroup || 'Unknown',
        identification: {
          type: personalForm.identificationType || 'National ID',
          number: personalForm.identificationNumber?.trim() || '',
        },
      };

      const res = await receptionService.updateProfile(payload);
      const updated = res?.data?.data || res?.data || {};
      setProfile((prev) => ({
        ...prev,
        ...updated,
        fullName: [updated.firstName, updated.middleName, updated.lastName].filter(Boolean).join(' ') || prev.fullName,
      }));
      setIsEditingPersonal(false);
      setFeedback({ type: 'success', text: 'Personal information updated successfully in database.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to update personal details.',
      });
    } finally {
      setSaving(false);
    }
  };

  // ─── 6. Save Contact Information ───────────────────────────────────
  const handleSaveContact = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const payload = {
        phone: contactForm.phone?.trim() || '',
        alternatePhone: contactForm.alternatePhone?.trim() || '',
        address: {
          street: contactForm.street?.trim() || '',
          line2: contactForm.line2?.trim() || '',
          city: contactForm.city?.trim() || '',
          state: contactForm.state?.trim() || '',
          postalCode: contactForm.postalCode?.trim() || '',
          country: contactForm.country?.trim() || 'USA',
        },
        emergencyContact: {
          name: contactForm.emergencyName?.trim() || '',
          relation: contactForm.emergencyRelation?.trim() || '',
          phone: contactForm.emergencyPhone?.trim() || '',
          alternatePhone: contactForm.emergencyAltPhone?.trim() || '',
        },
      };

      const res = await receptionService.updateProfile(payload);
      const updated = res?.data?.data || res?.data || {};
      setProfile((prev) => ({
        ...prev,
        phone: updated.phone || prev.phone,
        alternatePhone: updated.alternatePhone || prev.alternatePhone,
        address: updated.address || prev.address,
        emergencyContact: updated.emergencyContact || prev.emergencyContact,
      }));
      setIsEditingContact(false);
      setFeedback({ type: 'success', text: 'Contact details and address updated successfully in database.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to update contact details.',
      });
    } finally {
      setSaving(false);
    }
  };

  // ─── 7. Upload Document ────────────────────────────────────────────
  const handleUploadDocument = async (e) => {
    e.preventDefault();
    if (!docUploadForm.file) {
      setFeedback({ type: 'error', text: 'Please select a file to upload.' });
      return;
    }

    const formData = new FormData();
    formData.append('document', docUploadForm.file);
    formData.append('documentName', docUploadForm.documentName || docUploadForm.file.name);
    formData.append('documentType', docUploadForm.documentType);

    setUploadingDoc(true);
    setFeedback(null);
    try {
      const res = await receptionService.uploadProfileDocument(formData);
      const docs = res?.data?.data?.documents || res?.data?.documents || [];
      setProfile((prev) => ({ ...prev, documents: docs }));
      setDocUploadForm({ documentName: '', documentType: 'Identity Document', file: null });
      if (docFileInputRef.current) docFileInputRef.current.value = '';
      setFeedback({ type: 'success', text: 'Employee document uploaded and catalogued successfully!' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to upload document.',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDocument = async (documentId, docName) => {
    if (!window.confirm(`Are you sure you want to delete the document "${docName}"?`)) {
      return;
    }
    setFeedback(null);
    try {
      const res = await receptionService.deleteProfileDocument(documentId);
      const docs = res?.data?.data?.documents || res?.data?.documents || [];
      setProfile((prev) => ({ ...prev, documents: docs }));
      setFeedback({ type: 'success', text: `Document "${docName}" removed successfully.` });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to delete document.',
      });
    }
  };

  // ─── 8. Change Password ────────────────────────────────────────────
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setFeedback(null);

    if (!passwordForm.currentPassword) {
      setFeedback({ type: 'error', text: 'Please enter your current password.' });
      return;
    }
    if (passwordForm.newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'New password must be at least 8 characters long.' });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFeedback({ type: 'error', text: 'New password and confirmation do not match.' });
      return;
    }
    if (passwordForm.currentPassword === passwordForm.newPassword) {
      setFeedback({ type: 'error', text: 'New password must be different from current password.' });
      return;
    }

    setChangingPassword(true);
    try {
      await receptionService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setFeedback({ type: 'success', text: 'Account password changed successfully! Audit log created.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to change password. Please check your current password.',
      });
    } finally {
      setChangingPassword(false);
    }
  };

  // ─── 9. Revoke Other Sessions ──────────────────────────────────────
  const handleRevokeSessions = async () => {
    if (!window.confirm('Are you sure you want to terminate all other active login sessions across devices?')) {
      return;
    }
    setFeedback(null);
    try {
      await receptionService.revokeOtherSessions();
      setProfile((prev) => ({ ...prev, activeSessionsCount: 1 }));
      setFeedback({ type: 'success', text: 'All other active sessions have been securely terminated.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to revoke sessions.',
      });
    }
  };

  // ─── 10. Save Notification Preferences ─────────────────────────────
  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setSavingPrefs(true);
    setFeedback(null);
    try {
      await receptionService.updateNotificationPreferences({ preferences: prefsForm });
      setProfile((prev) => ({ ...prev, preferences: prefsForm }));
      setFeedback({ type: 'success', text: 'Notification preferences saved and synchronized with Front Desk portal.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.response?.data?.message || err?.message || 'Failed to save notification preferences.',
      });
    } finally {
      setSavingPrefs(false);
    }
  };

  // ─── Helper: Age Calculation ───────────────────────────────────────
  const calculateAge = useCallback((dobString) => {
    if (!dobString) return '';
    const birthDate = new Date(dobString);
    if (isNaN(birthDate.getTime())) return '';
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return age >= 0 ? age : 0;
  }, []);

  // ─── Helper: Password Strength Evaluation ─────────────────────────
  const hasMinLen = passwordForm.newPassword.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(passwordForm.newPassword);
  const hasNumber = /[0-9]/.test(passwordForm.newPassword);
  const isPwMatch = passwordForm.newPassword && passwordForm.newPassword === passwordForm.confirmPassword;

  // ─── Render Skeletons / Loading ────────────────────────────────────
  if (loading && !profile.id) {
    return (
      <div className="rec-profile-container">
        <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748b' }}>
          <RefreshCw size={32} className="rec-spin" style={{ color: '#0891b2', margin: '0 auto 1rem' }} />
          <p style={{ fontWeight: 600 }}>Loading Receptionist Profile & Security...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="rec-profile-container">
      {/* ── 1. Top Header ── */}
      <div className="rec-profile-header">
        <div className="rec-profile-badge">
          <Briefcase size={13} />
          <span>FRONT DESK PERSONNEL</span>
        </div>
        <h1 className="rec-profile-title">My Profile</h1>
        <p className="rec-profile-subtitle">
          Manage your front-desk personnel profile, contact details, employee credentials, security settings, and work activity.
        </p>
      </div>

      {/* ── 2. Feedback Alert Banner ── */}
      {feedback && (
        <div className={`rec-profile-alert rec-profile-alert--${feedback.type}`}>
          {feedback.type === 'error' ? (
            <AlertCircle size={20} style={{ flexShrink: 0 }} />
          ) : feedback.type === 'success' ? (
            <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
          ) : (
            <Info size={20} style={{ flexShrink: 0 }} />
          )}
          <span style={{ flex: 1 }}>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit', fontSize: '1.2rem', padding: '0 0.25rem' }}
          >
            ×
          </button>
        </div>
      )}

      {/* ── 3. Profile Summary Hero Card ── */}
      <div className="rec-profile-hero">
        <div className="rec-profile-hero-left">
          {/* Avatar with Camera Icon Overlay */}
          <div className="rec-profile-avatar-wrapper">
            {profile.profileImage ? (
              <img
                src={profile.profileImage}
                alt={profile.fullName || 'Receptionist'}
                className="rec-profile-avatar-img"
              />
            ) : (
              <div className="rec-profile-avatar-fallback">
                {(profile.firstName || 'R').charAt(0).toUpperCase()}
              </div>
            )}

            {/* Hidden File Input */}
            <input
              type="file"
              ref={photoInputRef}
              onChange={handlePhotoSelect}
              accept="image/png, image/jpeg, image/jpg, image/webp"
              style={{ display: 'none' }}
            />

            {/* Photo Action Button */}
            <button
              type="button"
              className="rec-profile-avatar-btn"
              title="Upload profile photo"
              onClick={() => photoInputRef.current?.click()}
              disabled={uploadingPhoto}
            >
              {uploadingPhoto ? <RefreshCw size={14} className="rec-spin" /> : <Camera size={14} />}
            </button>
          </div>

          {/* Details */}
          <div className="rec-profile-hero-info">
            <h2 className="rec-profile-hero-name">
              {profile.fullName || `${profile.firstName} ${profile.lastName}`}
              {profile.profileImage && (
                <button
                  type="button"
                  onClick={handleDeletePhoto}
                  className="rec-btn rec-btn--danger rec-btn--sm"
                  style={{ padding: '0.15rem 0.45rem', fontSize: '0.72rem', height: '24px' }}
                  title="Remove profile photo"
                >
                  <Trash2 size={12} />
                  <span>Remove Photo</span>
                </button>
              )}
            </h2>

            <div className="rec-profile-tags">
              <span className="rec-profile-tag rec-profile-tag--id">
                {profile.employeeId || 'REC-63DE'}
              </span>
              <span className="rec-profile-tag rec-profile-tag--role">
                {profile.roleName || 'RECEPTIONIST'}
              </span>
              <span className="rec-profile-tag rec-profile-tag--status">
                ● ACTIVE
              </span>
              <span className="rec-profile-tag rec-profile-tag--branch">
                <Building size={12} />
                {profile.hospitalBranch || 'MAIN-01'}
              </span>
            </div>

            <div className="rec-profile-hero-meta">
              <span>{profile.designation || 'Front Desk Operations Specialist'}</span>
              <span>•</span>
              <span>{profile.department || 'Reception & Front Desk'}</span>
              <span>•</span>
              <span>{profile.deskLocation}</span>
            </div>
          </div>
        </div>

        {/* Hero Right: Profile Completion & Quick Actions */}
        <div className="rec-profile-hero-right">
          <div className="rec-profile-completion-box">
            <div className="rec-profile-completion-header">
              <span>Profile Completion</span>
              <span>{profile.completionPercentage}%</span>
            </div>
            <div className="rec-profile-completion-bar">
              <div
                className="rec-profile-completion-fill"
                style={{ width: `${profile.completionPercentage}%` }}
              />
            </div>
          </div>

          <div className="rec-profile-hero-actions">
            <button
              type="button"
              className="rec-btn rec-btn--primary rec-btn--sm"
              onClick={() => {
                setActiveSubTab('personal');
                setIsEditingPersonal(true);
              }}
            >
              Edit Profile
            </button>
            </div>
        </div>
      </div>

      {/* ── 4. Navigation Tabs ── */}
      <div className="rec-profile-tabs">
        <button
          type="button"
          onClick={() => setActiveSubTab('personal')}
          className={`rec-profile-tab-btn ${activeSubTab === 'personal' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <User size={16} />
          <span>Personal Information</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('professional')}
          className={`rec-profile-tab-btn ${activeSubTab === 'professional' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <Briefcase size={16} />
          <span>Professional Information</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('contact')}
          className={`rec-profile-tab-btn ${activeSubTab === 'contact' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <Phone size={16} />
          <span>Contact Information</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('documents')}
          className={`rec-profile-tab-btn ${activeSubTab === 'documents' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <FileText size={16} />
          <span>Employee Documents</span>
          <span className="rec-profile-tab-badge">{profile.documents?.length || 0}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('work')}
          className={`rec-profile-tab-btn ${activeSubTab === 'work' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <Calendar size={16} />
          <span>Attendance & Leaves</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('security')}
          className={`rec-profile-tab-btn ${activeSubTab === 'security' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <ShieldCheck size={16} />
          <span>Account Security</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('notifications')}
          className={`rec-profile-tab-btn ${activeSubTab === 'notifications' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <Bell size={16} />
          <span>Notification Preferences</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSubTab('activity')}
          className={`rec-profile-tab-btn ${activeSubTab === 'activity' ? 'rec-profile-tab-btn--active' : ''}`}
        >
          <Clock size={16} />
          <span>Account Activity</span>
        </button>
      </div>

      {/* ── 5. Tab Content ── */}

      {/* ──── TAB 1: Personal Information ──── */}
      {activeSubTab === 'personal' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <User size={18} style={{ color: '#0891b2' }} />
                <span>Personal Information</span>
              </h2>
              <p className="rec-profile-card-desc">
                Demographic and identity details recorded in your employee record.
              </p>
            </div>
            {!isEditingPersonal ? (
              <button
                type="button"
                className="rec-btn rec-btn--primary rec-btn--sm"
                onClick={() => setIsEditingPersonal(true)}
              >
                Edit Details
              </button>
            ) : (
              <button
                type="button"
                className="rec-btn rec-btn--secondary rec-btn--sm"
                onClick={() => {
                  setIsEditingPersonal(false);
                  setPersonalForm({
                    firstName: profile.firstName || '',
                    middleName: profile.middleName || '',
                    lastName: profile.lastName || '',
                    dateOfBirth: profile.dateOfBirth ? profile.dateOfBirth.split('T')[0] : '',
                    gender: profile.gender || 'prefer_not_to_say',
                    bloodGroup: profile.bloodGroup || 'Unknown',
                    identificationType: profile.identification?.type || 'National ID',
                    identificationNumber: profile.identification?.number || '',
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>

          {!isEditingPersonal ? (
            /* View Mode */
            <div className="rec-info-grid">
              <div className="rec-info-item">
                <span className="rec-info-label">Full Legal Name</span>
                <span className="rec-info-value">{profile.fullName || `${profile.firstName} ${profile.lastName}`}</span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Date of Birth</span>
                <span className="rec-info-value">
                  {profile.dateOfBirth
                    ? `${new Date(profile.dateOfBirth).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })} (${calculateAge(profile.dateOfBirth)} yrs)`
                    : <span className="rec-info-value--empty">Not Recorded</span>}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Gender</span>
                <span className="rec-info-value" style={{ textTransform: 'capitalize' }}>
                  {profile.gender ? profile.gender.replace('_', ' ') : 'Not Specified'}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Blood Group</span>
                <span className="rec-info-value">{profile.bloodGroup || 'Unknown'}</span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Identification Document</span>
                <span className="rec-info-value">
                  {profile.identification?.type || 'National ID'}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Document ID Number</span>
                <span className="rec-info-value">
                  {profile.identification?.maskedNumber || 'Not Provided'}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Emergency Contact Name</span>
                <span className="rec-info-value">
                  {profile.emergencyContact?.name || <span className="rec-info-value--empty">Not Recorded</span>}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Emergency Relationship</span>
                <span className="rec-info-value">
                  {profile.emergencyContact?.relation || <span className="rec-info-value--empty">Not Recorded</span>}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Emergency Phone</span>
                <span className="rec-info-value">
                  {profile.emergencyContact?.phone || <span className="rec-info-value--empty">Not Recorded</span>}
                </span>
              </div>
            </div>
          ) : (
            /* Edit Mode */
            <form onSubmit={handleSavePersonal}>
              <div className="rec-form-grid">
                <div className="rec-form-group">
                  <label className="rec-form-label">
                    First Name <span className="rec-form-label-required">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={50}
                    value={personalForm.firstName || ''}
                    onChange={(e) => setPersonalForm({ ...personalForm, firstName: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Middle Name</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={personalForm.middleName || ''}
                    onChange={(e) => setPersonalForm({ ...personalForm, middleName: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Last Name</label>
                  <input
                    type="text"
                    maxLength={50}
                    value={personalForm.lastName || ''}
                    onChange={(e) => setPersonalForm({ ...personalForm, lastName: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Date of Birth</label>
                  <input
                    type="date"
                    max={new Date().toISOString().split('T')[0]}
                    value={personalForm.dateOfBirth || ''}
                    onChange={(e) => setPersonalForm({ ...personalForm, dateOfBirth: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Gender</label>
                  <select
                    value={personalForm.gender || 'prefer_not_to_say'}
                    onChange={(e) => setPersonalForm({ ...personalForm, gender: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="prefer_not_to_say">Prefer Not To Say</option>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Blood Group</label>
                  <select
                    value={personalForm.bloodGroup || 'Unknown'}
                    onChange={(e) => setPersonalForm({ ...personalForm, bloodGroup: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="Unknown">Unknown</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Identification Document Type</label>
                  <select
                    value={personalForm.identificationType || 'National ID'}
                    onChange={(e) => setPersonalForm({ ...personalForm, identificationType: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="National ID">National ID</option>
                    <option value="Passport">Passport</option>
                    <option value="Driver License">Driver License</option>
                    <option value="State ID">State ID</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Document Identification Number</label>
                  <input
                    type="text"
                    placeholder="Enter ID number"
                    value={personalForm.identificationNumber || ''}
                    onChange={(e) => setPersonalForm({ ...personalForm, identificationNumber: e.target.value })}
                    className="rec-form-input"
                  />
                </div>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setIsEditingPersonal(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rec-btn rec-btn--primary"
                  disabled={saving}
                >
                  {saving ? <RefreshCw size={16} className="rec-spin" /> : 'Save Changes'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ──── TAB 2: Professional Information (Read-Only) ──── */}
      {activeSubTab === 'professional' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <Briefcase size={18} style={{ color: '#0891b2' }} />
                <span>Professional & Employment Information</span>
              </h2>
              <p className="rec-profile-card-desc">
                Hospital organizational assignment and front-desk operational credentials.
              </p>
            </div>
            <span className="rec-profile-tag rec-profile-tag--role" style={{ fontSize: '0.8rem' }}>
              READ-ONLY • ADMINISTRATIVE GOVERNANCE
            </span>
          </div>

          <div className="rec-info-grid">
            <div className="rec-info-item">
              <span className="rec-info-label">Employee ID</span>
              <span className="rec-info-value" style={{ fontFamily: 'monospace', fontWeight: 800 }}>
                {profile.employeeId || 'REC-63DE'}
              </span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Job Designation</span>
              <span className="rec-info-value">{profile.designation || 'Front Desk Operations Specialist'}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Department</span>
              <span className="rec-info-value">{profile.department || 'Reception & Front Desk'}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Hospital Branch</span>
              <span className="rec-info-value">{profile.hospitalBranch || 'MAIN-01'}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Duty Station Location</span>
              <span className="rec-info-value">{profile.deskLocation}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Assigned Shift</span>
              <span className="rec-info-value">{profile.shift}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Working Hours</span>
              <span className="rec-info-value">
                {profile.workingHours?.start} - {profile.workingHours?.end}
              </span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Employment Type</span>
              <span className="rec-info-value">{profile.employmentType}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Reporting Manager</span>
              <span className="rec-info-value">{profile.reportingManager}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Employment Status</span>
              <span className="rec-info-value" style={{ color: '#16a34a' }}>
                {profile.employmentStatus}
              </span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Assigned System Role</span>
              <span className="rec-info-value">{profile.roleName || 'RECEPTIONIST'}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Staff Member Since</span>
              <span className="rec-info-value">
                {profile.createdAt
                  ? new Date(profile.createdAt).toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' })
                  : 'Active Service'}
              </span>
            </div>
          </div>

          <div className="rec-profile-notice">
            <Info size={18} style={{ color: '#0891b2', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Administrative Governance Policy:</strong> Role assignments, departmental transfers, employee IDs, and designations are centrally configured by the Hospital Human Resources and System Administration departments. Reception staff cannot self-elevate permissions or alter organizational designations.
            </div>
          </div>
        </div>
      )}

      {/* ──── TAB 3: Contact Information ──── */}
      {activeSubTab === 'contact' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <Phone size={18} style={{ color: '#0891b2' }} />
                <span>Contact Information & Residential Address</span>
              </h2>
              <p className="rec-profile-card-desc">
                Official and personal contact details, residential address, and emergency notifications.
              </p>
            </div>
            {!isEditingContact ? (
              <button
                type="button"
                className="rec-btn rec-btn--primary rec-btn--sm"
                onClick={() => setIsEditingContact(true)}
              >
                Edit Contact Info
              </button>
            ) : (
              <button
                type="button"
                className="rec-btn rec-btn--secondary rec-btn--sm"
                onClick={() => {
                  setIsEditingContact(false);
                  setContactForm({
                    phone: profile.phone || '',
                    alternatePhone: profile.alternatePhone || '',
                    street: profile.address?.street || '',
                    line2: profile.address?.line2 || '',
                    city: profile.address?.city || '',
                    state: profile.address?.state || '',
                    postalCode: profile.address?.postalCode || '',
                    country: profile.address?.country || 'USA',
                    emergencyName: profile.emergencyContact?.name || '',
                    emergencyRelation: profile.emergencyContact?.relation || '',
                    emergencyPhone: profile.emergencyContact?.phone || '',
                    emergencyAltPhone: profile.emergencyContact?.alternatePhone || '',
                  });
                }}
              >
                Cancel
              </button>
            )}
          </div>

          {!isEditingContact ? (
            /* View Mode */
            <div className="rec-info-grid">
              <div className="rec-info-item">
                <span className="rec-info-label">Official Work Email</span>
                <span className="rec-info-value" style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span>{profile.email}</span>
                  <span className="rec-status-pill rec-status-pill--verified" style={{ fontSize: '0.68rem' }}>
                    <CheckCircle2 size={11} /> Verified
                  </span>
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Primary Contact Phone</span>
                <span className="rec-info-value">
                  {profile.phone || <span className="rec-info-value--empty">Not Provided</span>}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Alternate Phone</span>
                <span className="rec-info-value">
                  {profile.alternatePhone || <span className="rec-info-value--empty">None</span>}
                </span>
              </div>

              <div className="rec-info-item" style={{ gridColumn: 'span 2' }}>
                <span className="rec-info-label">Residential Address</span>
                <span className="rec-info-value">
                  {profile.address?.street || profile.address?.city ? (
                    `${profile.address.street}${profile.address.line2 ? `, ${profile.address.line2}` : ''}, ${profile.address.city}, ${profile.address.state} ${profile.address.postalCode}, ${profile.address.country}`
                  ) : (
                    <span className="rec-info-value--empty">No address on file</span>
                  )}
                </span>
              </div>

              <div className="rec-info-item">
                <span className="rec-info-label">Emergency Contact</span>
                <span className="rec-info-value">
                  {profile.emergencyContact?.name ? (
                    `${profile.emergencyContact.name} (${profile.emergencyContact.relation || 'Contact'}) - ${profile.emergencyContact.phone}`
                  ) : (
                    <span className="rec-info-value--empty">Not Configured</span>
                  )}
                </span>
              </div>
            </div>
          ) : (
            /* Edit Mode */
            <form onSubmit={handleSaveContact}>
              <div className="rec-form-grid">
                <div className="rec-form-group">
                  <label className="rec-form-label">Official Email (Read-Only)</label>
                  <input
                    type="email"
                    disabled
                    value={profile.email}
                    className="rec-form-input rec-form-input--disabled"
                  />
                  <span className="rec-form-hint">Official staff login emails can only be altered by IT Administration.</span>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Primary Mobile Phone</label>
                  <input
                    type="tel"
                    placeholder="+1 555-010-2834"
                    value={contactForm.phone || ''}
                    onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Alternate Mobile Phone</label>
                  <input
                    type="tel"
                    placeholder="Optional secondary phone"
                    value={contactForm.alternatePhone || ''}
                    onChange={(e) => setContactForm({ ...contactForm, alternatePhone: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group rec-form-group--full">
                  <label className="rec-form-label">Street Address</label>
                  <input
                    type="text"
                    placeholder="123 Hospital Blvd, Apt 4B"
                    value={contactForm.street || ''}
                    onChange={(e) => setContactForm({ ...contactForm, street: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">City</label>
                  <input
                    type="text"
                    placeholder="Springfield"
                    value={contactForm.city || ''}
                    onChange={(e) => setContactForm({ ...contactForm, city: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">State / Province</label>
                  <input
                    type="text"
                    placeholder="IL"
                    value={contactForm.state || ''}
                    onChange={(e) => setContactForm({ ...contactForm, state: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Postal / ZIP Code</label>
                  <input
                    type="text"
                    placeholder="62701"
                    value={contactForm.postalCode || ''}
                    onChange={(e) => setContactForm({ ...contactForm, postalCode: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Emergency Contact Name</label>
                  <input
                    type="text"
                    placeholder="Family member or contact name"
                    value={contactForm.emergencyName || ''}
                    onChange={(e) => setContactForm({ ...contactForm, emergencyName: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Emergency Relationship</label>
                  <input
                    type="text"
                    placeholder="Spouse / Parent / Sibling"
                    value={contactForm.emergencyRelation || ''}
                    onChange={(e) => setContactForm({ ...contactForm, emergencyRelation: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Emergency Contact Phone</label>
                  <input
                    type="tel"
                    placeholder="+1 555-999-0123"
                    value={contactForm.emergencyPhone || ''}
                    onChange={(e) => setContactForm({ ...contactForm, emergencyPhone: e.target.value })}
                    className="rec-form-input"
                  />
                </div>
              </div>

              <div style={{ marginTop: '1.5rem', display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button
                  type="button"
                  className="rec-btn rec-btn--secondary"
                  onClick={() => setIsEditingContact(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rec-btn rec-btn--primary"
                  disabled={saving}
                >
                  {saving ? <RefreshCw size={16} className="rec-spin" /> : 'Save Contact Details'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* ──── TAB 4: Employee Documents ──── */}
      {activeSubTab === 'documents' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <FileText size={18} style={{ color: '#0891b2' }} />
                <span>Employee Documents & Compliance Files</span>
              </h2>
              <p className="rec-profile-card-desc">
                Upload and inspect permitted identity documents, training certificates, and employment letters.
              </p>
            </div>
            <span className="rec-profile-tag rec-profile-tag--id">
              {profile.documents?.length || 0} File(s)
            </span>
          </div>

          {/* Upload Form Box */}
          <div className="rec-upload-box">
            <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.75rem 0', color: '#0f172a' }}>
              Upload New Employee Document
            </h3>
            <form onSubmit={handleUploadDocument}>
              <div className="rec-form-grid">
                <div className="rec-form-group">
                  <label className="rec-form-label">Document Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Government National ID Card"
                    value={docUploadForm.documentName}
                    onChange={(e) => setDocUploadForm({ ...docUploadForm, documentName: e.target.value })}
                    className="rec-form-input"
                  />
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Document Category</label>
                  <select
                    value={docUploadForm.documentType}
                    onChange={(e) => setDocUploadForm({ ...docUploadForm, documentType: e.target.value })}
                    className="rec-form-select"
                  >
                    <option value="Identity Document">Identity Document</option>
                    <option value="Educational Certificate">Educational Certificate</option>
                    <option value="Employment Contract">Employment Contract</option>
                    <option value="Appointment Letter">Appointment Letter</option>
                    <option value="Background Clearance">Background Clearance</option>
                    <option value="Other HR Document">Other HR Document</option>
                  </select>
                </div>

                <div className="rec-form-group">
                  <label className="rec-form-label">Select File (PDF, PNG, JPG max 5MB) *</label>
                  <input
                    type="file"
                    required
                    ref={docFileInputRef}
                    accept=".pdf, .png, .jpg, .jpeg"
                    onChange={(e) => setDocUploadForm({ ...docUploadForm, file: e.target.files?.[0] || null })}
                    className="rec-form-input"
                    style={{ padding: '0.45rem' }}
                  />
                </div>

                <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                  <button
                    type="submit"
                    className="rec-btn rec-btn--primary"
                    style={{ width: '100%', height: '38px' }}
                    disabled={uploadingDoc}
                  >
                    {uploadingDoc ? (
                      <>
                        <RefreshCw size={14} className="rec-spin" />
                        <span>Uploading...</span>
                      </>
                    ) : (
                      <>
                        <Upload size={14} />
                        <span>Upload File</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>
          </div>

          {/* Documents Table */}
          {(!profile.documents || profile.documents.length === 0) ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
              <FileText size={40} style={{ color: '#cbd5e1', margin: '0 auto 0.75rem' }} />
              <p style={{ fontWeight: 600, margin: '0 0 0.25rem 0' }}>No Employee Documents Uploaded</p>
              <p style={{ fontSize: '0.82rem', margin: 0 }}>Use the form above to catalog your ID, certifications, or employment papers.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="rec-docs-table">
                <thead>
                  <tr>
                    <th>Document Name</th>
                    <th>Category</th>
                    <th>Upload Date</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {profile.documents.map((doc) => (
                    <tr key={doc.id || doc._id}>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: '#0f172a' }}>
                          <FileText size={16} style={{ color: '#0891b2' }} />
                          <span>{doc.documentName}</span>
                        </div>
                        {doc.fileSize ? (
                          <div style={{ fontSize: '0.72rem', color: '#94a3b8', marginLeft: '1.5rem' }}>
                            {(doc.fileSize / 1024).toFixed(1)} KB
                          </div>
                        ) : null}
                      </td>
                      <td>
                        <span className="rec-profile-tag rec-profile-tag--branch">
                          {doc.documentType}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: '#64748b' }}>
                        {doc.uploadDate
                          ? new Date(doc.uploadDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
                          : 'Recent'}
                      </td>
                      <td>
                        <span className={`rec-status-pill rec-status-pill--${doc.verificationStatus === 'verified' ? 'verified' : doc.verificationStatus === 'rejected' ? 'rejected' : 'pending'}`}>
                          {doc.verificationStatus === 'verified' ? 'Verified' : doc.verificationStatus === 'rejected' ? 'Rejected' : 'Pending Verification'}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                          {doc.fileUrl && (
                            <a
                              href={doc.fileUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="rec-btn rec-btn--secondary rec-btn--sm"
                              title="View Document"
                            >
                              <Download size={13} />
                              <span>View</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDeleteDocument(doc.id || doc._id, doc.documentName)}
                            className="rec-btn rec-btn--danger rec-btn--sm"
                            title="Delete Document"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ──── TAB 5: Attendance & Leaves ──── */}
      {activeSubTab === 'work' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <Calendar size={18} style={{ color: '#0891b2' }} />
                <span>Attendance, Shift & Leave Information</span>
              </h2>
              <p className="rec-profile-card-desc">
                Front-desk duty station schedule, shift timings, and official leave entitlement balances.
              </p>
            </div>
            <button
              type="button"
              className="rec-btn rec-btn--secondary rec-btn--sm"
              onClick={fetchWorkSummary}
              disabled={loadingWorkSummary}
            >
              <RefreshCw size={14} className={loadingWorkSummary ? 'rec-spin' : ''} />
              <span>Refresh Work Data</span>
            </button>
          </div>

          {/* Today's Duty Summary */}
          <div className="rec-info-grid" style={{ marginBottom: '1.5rem', background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
            <div className="rec-info-item">
              <span className="rec-info-label">Today's Duty Status</span>
              <span className="rec-info-value" style={{ color: '#16a34a', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <CheckCircle2 size={16} />
                <span>{workSummary.dutyDetails?.status || 'Present - On Duty'}</span>
              </span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Check-In Timestamp</span>
              <span className="rec-info-value">{workSummary.dutyDetails?.checkInTime || '08:00 AM'}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Assigned Shift</span>
              <span className="rec-info-value">{workSummary.dutyDetails?.assignedShift}</span>
            </div>

            <div className="rec-info-item">
              <span className="rec-info-label">Station Desk</span>
              <span className="rec-info-value">{workSummary.dutyDetails?.deskLocation}</span>
            </div>
          </div>

          {/* Leave Entitlements Cards Grid */}
          <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.85rem 0', color: '#0f172a' }}>
            Annual Leave Balances & Entitlements
          </h3>
          <div className="rec-leave-grid">
            <div className="rec-leave-card">
              <div className="rec-leave-count">{workSummary.leaveEntitlements?.casualLeave ?? 12}</div>
              <div className="rec-leave-label">Casual Leave (Days)</div>
            </div>
            <div className="rec-leave-card">
              <div className="rec-leave-count">{workSummary.leaveEntitlements?.sickLeave ?? 10}</div>
              <div className="rec-leave-label">Sick Leave (Days)</div>
            </div>
            <div className="rec-leave-card">
              <div className="rec-leave-count">{workSummary.leaveEntitlements?.annualLeave ?? 15}</div>
              <div className="rec-leave-label">Annual Leave (Days)</div>
            </div>
            <div className="rec-leave-card">
              <div className="rec-leave-count">{workSummary.leaveEntitlements?.emergencyLeave ?? 5}</div>
              <div className="rec-leave-label">Emergency Leave (Days)</div>
            </div>
            <div className="rec-leave-card">
              <div className="rec-leave-count">{workSummary.leaveEntitlements?.studyLeave ?? 7}</div>
              <div className="rec-leave-label">Study / Training (Days)</div>
            </div>
          </div>

          {/* Recent Leave Requests History */}
          <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '1.5rem 0 0.75rem 0', color: '#0f172a' }}>
            Recent Leave Applications
          </h3>
          {workSummary.recentLeaves.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '1.5rem 1rem', color: '#64748b', background: '#f8fafc', borderRadius: '8px' }}>
              <p style={{ margin: 0, fontSize: '0.88rem' }}>No recent leave requests logged in employee history.</p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="rec-docs-table">
                <thead>
                  <tr>
                    <th>Leave ID</th>
                    <th>Type</th>
                    <th>Dates</th>
                    <th>Days</th>
                    <th>Status</th>
                    <th>Reason / Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {workSummary.recentLeaves.map((l) => (
                    <tr key={l.id || l.leaveId}>
                      <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{l.leaveId}</td>
                      <td>{l.leaveType}</td>
                      <td>
                        {new Date(l.startDate).toLocaleDateString([], { month: 'short', day: 'numeric' })} -{' '}
                        {new Date(l.endDate).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                      </td>
                      <td>{l.daysCount} d</td>
                      <td>
                        <span className={`rec-status-pill rec-status-pill--${l.status === 'Approved' ? 'verified' : l.status === 'Cancelled' ? 'rejected' : 'pending'}`}>
                          {l.status}
                        </span>
                      </td>
                      <td style={{ fontSize: '0.82rem', color: '#64748b' }}>
                        {l.reason || l.reviewerRemarks || 'Standard leave'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="rec-profile-notice">
            <Info size={18} style={{ color: '#0891b2', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Workforce & Leave Administration:</strong> Biometric card swipes and official leave approvals are managed centrally by the Hospital HR & Workforce Management system. Historical attendance modification is restricted to authorized HR administrators.
            </div>
          </div>
        </div>
      )}

      {/* ──── TAB 6: Account Security ──── */}
      {activeSubTab === 'security' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <ShieldCheck size={18} style={{ color: '#0891b2' }} />
                <span>Account Security & Credentials</span>
              </h2>
              <p className="rec-profile-card-desc">
                Update account password, monitor active sessions, and verify security protocols.
              </p>
            </div>
            <span className="rec-status-pill rec-status-pill--verified">
              <CheckCircle2 size={13} /> SECURE ACCOUNT
            </span>
          </div>

          <div className="rec-form-grid--2col">
            {/* Left Column: Change Password */}
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem 0', color: '#0f172a' }}>
                Change Account Password
              </h3>

              <form onSubmit={handleChangePassword}>
                <div className="rec-form-group" style={{ marginBottom: '1rem' }}>
                  <label className="rec-form-label">
                    Current Password <span className="rec-form-label-required">*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      required
                      placeholder="Enter current password"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                      className="rec-form-input"
                      style={{ paddingRight: '2.5rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                      style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                    >
                      {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="rec-form-group" style={{ marginBottom: '1rem' }}>
                  <label className="rec-form-label">
                    New Password <span className="rec-form-label-required">*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      required
                      placeholder="At least 8 characters"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      className="rec-form-input"
                      style={{ paddingRight: '2.5rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPw(!showNewPw)}
                      style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                    >
                      {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {/* Password Rules Checklist */}
                  <div className="rec-password-rules">
                    <div className={`rec-rule-item ${hasMinLen ? 'rec-rule-item--valid' : 'rec-rule-item--invalid'}`}>
                      <span>{hasMinLen ? '✓' : '○'}</span>
                      <span>At least 8 characters long</span>
                    </div>
                    <div className={`rec-rule-item ${hasLetter ? 'rec-rule-item--valid' : 'rec-rule-item--invalid'}`}>
                      <span>{hasLetter ? '✓' : '○'}</span>
                      <span>Contains letters (a-z, A-Z)</span>
                    </div>
                    <div className={`rec-rule-item ${hasNumber ? 'rec-rule-item--valid' : 'rec-rule-item--invalid'}`}>
                      <span>{hasNumber ? '✓' : '○'}</span>
                      <span>Contains numbers (0-9)</span>
                    </div>
                  </div>
                </div>

                <div className="rec-form-group" style={{ marginBottom: '1.25rem' }}>
                  <label className="rec-form-label">
                    Confirm New Password <span className="rec-form-label-required">*</span>
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      required
                      placeholder="Repeat new password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                      className="rec-form-input"
                      style={{ paddingRight: '2.5rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPw(!showConfirmPw)}
                      style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                    >
                      {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  {passwordForm.confirmPassword && (
                    <span style={{ fontSize: '0.75rem', color: isPwMatch ? '#16a34a' : '#ef4444', marginTop: '0.2rem' }}>
                      {isPwMatch ? '✓ Passwords match' : '✕ Passwords do not match'}
                    </span>
                  )}
                </div>

                <button
                  type="submit"
                  className="rec-btn rec-btn--primary"
                  disabled={changingPassword}
                >
                  {changingPassword ? (
                    <>
                      <RefreshCw size={16} className="rec-spin" />
                      <span>Saving New Password...</span>
                    </>
                  ) : (
                    'Update Account Password'
                  )}
                </button>
              </form>
            </div>

            {/* Right Column: Security Status & Session Management */}
            <div>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem 0', color: '#0f172a' }}>
                Security & Session Overview
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>Work Email Verification</div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Primary address: {profile.email}</div>
                    </div>
                    <span className="rec-status-pill rec-status-pill--verified">
                      <CheckCircle2 size={12} /> Verified
                    </span>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>Multi-Factor Authentication (MFA)</div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>Standard Hospital RBAC Security</div>
                    </div>
                    <span className="rec-profile-tag rec-profile-tag--branch">Standard Staff</span>
                  </div>
                </div>

                <div style={{ background: '#f8fafc', padding: '1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem', color: '#0f172a' }}>Active Login Sessions</div>
                      <div style={{ fontSize: '0.8rem', color: '#64748b' }}>
                        {profile.activeSessionsCount || 1} active session device(s)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRevokeSessions}
                      className="rec-btn rec-btn--danger rec-btn--sm"
                    >
                      Revoke Other Sessions
                    </button>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Last login recorded: {profile.lastLogin ? new Date(profile.lastLogin).toLocaleString() : 'Current Session'}
                  </div>
                </div>
              </div>

              <div className="rec-profile-notice rec-profile-notice--warning">
                <AlertCircle size={18} style={{ color: '#d97706', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <strong>Security Best Practice:</strong> Never share front-desk credentials. Ensure you log off when leaving the reception counter unattended to maintain patient data confidentiality.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ──── TAB 7: Notification Preferences ──── */}
      {activeSubTab === 'notifications' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <Bell size={18} style={{ color: '#0891b2' }} />
                <span>Front Desk Notification Preferences</span>
              </h2>
              <p className="rec-profile-card-desc">
                Configure channels and operational event categories that trigger alerts on your station.
              </p>
            </div>
            <button
              type="button"
              className="rec-btn rec-btn--secondary rec-btn--sm"
              onClick={() => onNavigateTab && onNavigateTab('notifications')}
            >
              <span>Open Notification Centre</span>
              <ExternalLink size={14} />
            </button>
          </div>

          <form onSubmit={handleSavePreferences}>
            {/* Channels Grid */}
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.85rem 0', color: '#0f172a' }}>
              Notification Delivery Channels
            </h3>
            <div className="rec-form-grid" style={{ marginBottom: '1.5rem' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefsForm.inApp)}
                  onChange={(e) => setPrefsForm({ ...prefsForm, inApp: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#0891b2' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>In-App Alerts</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Front-desk workstation banners & popups</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefsForm.email)}
                  onChange={(e) => setPrefsForm({ ...prefsForm, email: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#0891b2' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>Email Notifications</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Daily summaries to official work email</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefsForm.sms)}
                  onChange={(e) => setPrefsForm({ ...prefsForm, sms: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#0891b2' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>SMS Critical Alerts</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Urgent escalations to mobile device</div>
                </div>
              </label>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#f8fafc', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={Boolean(prefsForm.push)}
                  onChange={(e) => setPrefsForm({ ...prefsForm, push: e.target.checked })}
                  style={{ width: '18px', height: '18px', accentColor: '#0891b2' }}
                />
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>Browser Push Alerts</div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Desktop push while tab is in background</div>
                </div>
              </label>
            </div>

            {/* Event Categories Grid */}
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 0.85rem 0', color: '#0f172a' }}>
              Subscribed Event Categories
            </h3>
            <div className="rec-form-grid" style={{ marginBottom: '1.5rem' }}>
              {[
                { key: 'appointments', label: 'Appointments', desc: 'Bookings, reschedules, cancellations' },
                { key: 'registration', label: 'Patient Registration', desc: 'New patient enrollments' },
                { key: 'checkInOut', label: 'Check-In / Check-Out', desc: 'Patient arrivals and desk departures' },
                { key: 'queue', label: 'Queue & Tokens', desc: 'STAT emergency tokens and queue calls' },
                { key: 'admission', label: 'Inpatient Admissions', desc: 'Bed allocations and ward transfers' },
                { key: 'billing', label: 'Billing Coordination', desc: 'Invoice generation and desk receipts' },
                { key: 'laboratory', label: 'Laboratory Reports', desc: 'STAT diagnostic results verified' },
                { key: 'radiology', label: 'Radiology Imaging', desc: 'Urgent examinations finalized' },
                { key: 'system', label: 'System & Announcements', desc: 'Hospital-wide administration alerts' },
              ].map((item) => (
                <label key={item.key} style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', background: '#f8fafc', padding: '0.75rem 0.85rem', borderRadius: '6px', border: '1px solid #e2e8f0', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(prefsForm[item.key])}
                    onChange={(e) => setPrefsForm({ ...prefsForm, [item.key]: e.target.checked })}
                    style={{ width: '16px', height: '16px', accentColor: '#0891b2' }}
                  />
                  <div>
                    <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{item.label}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748b' }}>{item.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="submit"
                className="rec-btn rec-btn--primary"
                disabled={savingPrefs}
              >
                {savingPrefs ? <RefreshCw size={16} className="rec-spin" /> : 'Save Notification Preferences'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ──── TAB 8: Account Activity & Audit Log ──── */}
      {activeSubTab === 'activity' && (
        <div className="rec-profile-card">
          <div className="rec-profile-card-header">
            <div>
              <h2 className="rec-profile-card-title">
                <Clock size={18} style={{ color: '#0891b2' }} />
                <span>Account Activity & Security Audit Trail</span>
              </h2>
              <p className="rec-profile-card-desc">
                Immutable record of authenticated actions, profile updates, and login sessions.
              </p>
            </div>
            </div>

          {activityLogs.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: '#64748b' }}>
              <Clock size={36} style={{ color: '#cbd5e1', margin: '0 auto 0.75rem' }} />
              <p style={{ fontWeight: 600, margin: '0 0 0.25rem 0' }}>No Audit Logs Recorded</p>
              <p style={{ fontSize: '0.82rem', margin: 0 }}>Front-desk operational actions and profile modifications will automatically appear here.</p>
            </div>
          ) : (
            <div className="rec-activity-timeline">
              {activityLogs.map((log) => (
                <div key={log.id} className="rec-activity-item">
                  <div className="rec-activity-icon">
                    <ShieldCheck size={18} />
                  </div>
                  <div className="rec-activity-content">
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <span className="rec-activity-desc">{log.description}</span>
                      <span className="rec-status-pill rec-status-pill--verified" style={{ fontSize: '0.68rem' }}>
                        {log.status}
                      </span>
                    </div>

                    <div className="rec-activity-meta">
                      <span>{log.timestamp ? new Date(log.timestamp).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'Recently'}</span>
                      <span>•</span>
                      <span>Module: <strong>{log.module}</strong></span>
                      <span>•</span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                        <MapPin size={12} /> IP: {log.ipAddress}
                      </span>
                      <span>•</span>
                      <span>Client: {log.userAgent}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="rec-profile-notice">
            <Info size={18} style={{ color: '#0891b2', flexShrink: 0, marginTop: '2px' }} />
            <div>
              <strong>Audit Integrity Notice:</strong> Security audit logs are maintained for hospital compliance and cannot be cleared or modified by personnel. All administrative alterations and profile changes are tracked with IP timestamps.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
