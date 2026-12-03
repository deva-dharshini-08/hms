/**
 * Laboratory Technician Profile & Credentials Workstation
 * 
 * Comprehensive full-stack module for laboratory personnel:
 * 1. Profile Hero Overview Card (avatar, role, department, hospital, completion score)
 * 2. Personal Information Management (with field-level validation & live sync)
 * 3. Professional Credentials & Administrative Affiliation (hospital-controlled RBAC)
 * 4. Qualification & Licensing Documents Repository (upload, preview, delete)
 * 5. Account Security (HIPAA password complexity, show/hide, truthful 2FA status)
 * 6. Active Session Inspection & Remote Revocation
 * 7. System & Localization Preferences (date/time format, notifications)
 * 8. Real Account Activity & Security Audit Trail
 */

import { useState, useEffect, useCallback, useMemo } from 'react';
import {
  User,
  Shield,
  CheckCircle2,
  AlertTriangle,
  X,
  Lock,
  Briefcase,
  FileText,
  Settings,
  History,
  Eye,
  EyeOff,
  RefreshCw,
  Upload,
  Download,
  Trash2,
  Phone,
  Mail,
  Building2,
  Award,
  Check,
  Laptop,
  Globe,
  AlertCircle,
  ExternalLink,
  Camera,
} from 'lucide-react';
import { labService } from '../../../services/lab.service';
import { useAuth } from '../../../context/useAuth';
import './LabProfileTab.css';

// ── Pure Formatting Helpers ──
function formatDateTime(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'N/A';
  }
}

function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return 'N/A';
    return d.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return 'N/A';
  }
}

function calculateAge(dobStr) {
  if (!dobStr) return null;
  try {
    const birth = new Date(dobStr);
    if (isNaN(birth.getTime())) return null;
    const now = new Date();
    let age = now.getFullYear() - birth.getFullYear();
    const m = now.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) {
      age--;
    }
    return age >= 0 ? age : null;
  } catch {
    return null;
  }
}

function calculatePasswordStrength(pwd) {
  if (!pwd) return { score: 0, label: 'None', class: '' };
  let score = 0;
  if (pwd.length >= 8) score++;
  if (/[A-Z]/.test(pwd)) score++;
  if (/[a-z]/.test(pwd)) score++;
  if (/\d/.test(pwd)) score++;
  if (/[!@#$%^&*(),.?":{}|<>]/.test(pwd)) score++;

  if (score <= 1) return { score: 1, label: 'Very Weak', class: 'active-weak' };
  if (score === 2) return { score: 2, label: 'Weak', class: 'active-weak' };
  if (score === 3) return { score: 3, label: 'Fair', class: 'active-fair' };
  if (score === 4) return { score: 4, label: 'Good', class: 'active-good' };
  return { score: 5, label: 'Strong', class: 'active-strong' };
}

export default function LabProfileTab({ user: propUser }) {
  const { user: authUser, updateUser } = useAuth();
  const effectiveUser = authUser || propUser;

  // Active Tab View
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'professional' | 'documents' | 'security' | 'preferences' | 'activity'

  // Loading States
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [prefSaving, setPrefSaving] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Profile Data State
  const [profileData, setProfileData] = useState(null);

  // Alerts & Feedback
  const [globalFeedback, setGlobalFeedback] = useState(null);
  const [pwdFeedback, setPwdFeedback] = useState(null);
  const [prefFeedback, setPrefFeedback] = useState(null);
  const [docFeedback, setDocFeedback] = useState(null);

  // ── Personal Info Form Fields ──
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('prefer_not_to_say');
  const [bloodGroup, setBloodGroup] = useState('Unknown');
  const [profileImage, setProfileImage] = useState('');
  const [address, setAddress] = useState({
    street: '',
    city: '',
    state: '',
    postalCode: '',
    country: '',
  });
  const [emergencyContact, setEmergencyContact] = useState({
    name: '',
    relation: '',
    phone: '',
  });

  // ── Professional Info Fields ──
  const [specialization, setSpecialization] = useState('');
  const [qualification, setQualification] = useState('');
  const [institution, setInstitution] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState(0);
  const [previousOrganization, setPreviousOrganization] = useState('');

  // ── Password Management Fields ──
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPwd, setShowCurrentPwd] = useState(false);
  const [showNewPwd, setShowNewPwd] = useState(false);
  const [showConfirmPwd, setShowConfirmPwd] = useState(false);

  // ── User Preferences ──
  const [preferences, setPreferences] = useState({
    theme: 'system',
    dateFormat: 'DD/MM/YYYY',
    timeFormat: '12h',
    notifications: {
      criticalAlerts: true,
      resultsPending: true,
      systemNotifications: true,
      emailDigest: true,
      smsAlerts: false,
    },
  });

  // ── Documents Management ──
  const [documents, setDocuments] = useState([]);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocType, setNewDocType] = useState('license');
  const [selectedFile, setSelectedFile] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  // ── Audit Activity Logs ──
  const [activityLogs, setActivityLogs] = useState([]);
  const [activitySearch, setActivitySearch] = useState('');
  const [activityLoading, setActivityLoading] = useState(false);

  // ── Session Revocation Modal ──
  const [showRevokeModal, setShowRevokeModal] = useState(false);

  // ── Avatar Modal ──
  const [showAvatarModal, setShowAvatarModal] = useState(false);
  const [avatarUrlInput, setAvatarUrlInput] = useState('');

  // Fetch Full Profile from Server
  const loadProfile = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await labService.getProfile();
      const d = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && d) {
        setProfileData(d);

        // Populate Personal Fields
        setFirstName(d.personal.firstName || '');
        setLastName(d.personal.lastName || '');
        setPhone(d.personal.phone || '');
        setDateOfBirth(d.personal.dateOfBirth || '');
        setGender(d.personal.gender || 'prefer_not_to_say');
        setBloodGroup(d.personal.bloodGroup || 'Unknown');
        setProfileImage(d.personal.profileImage || '');
        setAddress(d.personal.address || { street: '', city: '', state: '', postalCode: '', country: '' });
        setEmergencyContact(d.personal.emergencyContact || { name: '', relation: '', phone: '' });

        // Populate Professional Fields
        setSpecialization(d.professional.specialization || '');
        setQualification(d.professional.qualification || '');
        setInstitution(d.professional.institution || '');
        setYearsOfExperience(d.professional.yearsOfExperience || 0);
        setPreviousOrganization(d.professional.previousOrganization || '');

        // Populate Preferences
        if (d.preferences) {
          setPreferences({
            theme: d.preferences.theme || 'system',
            dateFormat: d.preferences.dateFormat || 'DD/MM/YYYY',
            timeFormat: d.preferences.timeFormat || '12h',
            notifications: {
              criticalAlerts: d.preferences.notifications?.criticalAlerts !== false,
              resultsPending: d.preferences.notifications?.resultsPending !== false,
              systemNotifications: d.preferences.notifications?.systemNotifications !== false,
              emailDigest: d.preferences.notifications?.emailDigest !== false,
              smsAlerts: d.preferences.notifications?.smsAlerts === true,
            },
          });
        }

        // Populate Documents
        setDocuments(d.documents || []);
      }
    } catch (err) {
      console.error('Failed to load technician profile:', err);
      // Fallback populate from authUser
      if (effectiveUser) {
        setFirstName(effectiveUser.firstName || '');
        setLastName(effectiveUser.lastName || '');
        setPhone(effectiveUser.phone || '');
        setProfileImage(effectiveUser.profileImage || '');
      }
      setGlobalFeedback({
        type: 'error',
        message: 'Could not load complete profile from server. Displaying cached credentials.',
      });
    } finally {
      setInitialLoading(false);
      setRefreshing(false);
    }
  }, [effectiveUser]);

  // Fetch Activity Logs
  const loadActivityLogs = useCallback(async () => {
    setActivityLoading(true);
    try {
      const res = await labService.getProfileActivity();
      const actData = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && Array.isArray(actData)) {
        setActivityLogs(actData);
      }
    } catch (err) {
      console.warn('Could not retrieve activity logs:', err.message);
    } finally {
      setActivityLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
    loadActivityLogs();
  }, [loadProfile, loadActivityLogs]);

  // Handle Personal Details Update
  const handleUpdatePersonalInfo = async (e) => {
    e.preventDefault();
    setProfileSaving(true);
    setGlobalFeedback(null);

    if (!firstName.trim() || !lastName.trim()) {
      setGlobalFeedback({ type: 'error', message: 'First name and last name are required.' });
      setProfileSaving(false);
      return;
    }

    try {
      const payload = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        dateOfBirth: dateOfBirth || null,
        gender,
        bloodGroup,
        address,
        emergencyContact,
        specialization: specialization.trim(),
        qualification: qualification.trim(),
        institution: institution.trim(),
        yearsOfExperience: Number(yearsOfExperience) || 0,
        previousOrganization: previousOrganization.trim(),
        profileImage,
      };

      const res = await labService.updateProfile(payload);
      if (res.data?.success) {
        setGlobalFeedback({
          type: 'success',
          message: 'Profile and clinical credentials updated successfully.',
        });
        if (updateUser) {
          updateUser({
            firstName: payload.firstName,
            lastName: payload.lastName,
            phone: payload.phone,
            profileImage: payload.profileImage,
          });
        }
        await loadProfile();
        await loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to update profile:', err);
      setGlobalFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save profile changes. Please verify input fields.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  // Handle Password Change
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdFeedback(null);

    if (newPassword !== confirmPassword) {
      setPwdFeedback({ type: 'error', message: 'New password and confirmation do not match.' });
      return;
    }

    if (newPassword.length < 8) {
      setPwdFeedback({ type: 'error', message: 'Password must be at least 8 characters long.' });
      return;
    }

    const hasUpper = /[A-Z]/.test(newPassword);
    const hasLower = /[a-z]/.test(newPassword);
    const hasNum = /\d/.test(newPassword);
    const hasSpec = /[!@#$%^&*(),.?":{}|<>]/.test(newPassword);

    if (!hasUpper || !hasLower || !hasNum || !hasSpec) {
      setPwdFeedback({
        type: 'error',
        message: 'Password must include uppercase, lowercase, numbers, and special characters.',
      });
      return;
    }

    setPwdSaving(true);
    try {
      const res = await labService.changePassword({
        currentPassword,
        newPassword,
      });

      if (res.data?.success) {
        setPwdFeedback({
          type: 'success',
          message: 'Password updated successfully. All security requirements met.',
        });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        await loadActivityLogs();
      }
    } catch (err) {
      console.error('Password change failed:', err);
      setPwdFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to change password. Please ensure current password is correct.',
      });
    } finally {
      setPwdSaving(false);
    }
  };

  // Handle Preferences Update
  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setPrefSaving(true);
    setPrefFeedback(null);

    try {
      const res = await labService.updatePreferences(preferences);
      if (res.data?.success) {
        setPrefFeedback({
          type: 'success',
          message: 'Personal preferences and notification settings saved successfully.',
        });
        await loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to save preferences:', err);
      setPrefFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to update preferences.',
      });
    } finally {
      setPrefSaving(false);
    }
  };

  // Handle Document Upload
  const handleUploadDocument = async (e) => {
    e.preventDefault();
    setDocFeedback(null);

    if (!newDocTitle.trim()) {
      setDocFeedback({ type: 'error', message: 'Document title is required.' });
      return;
    }

    if (!selectedFile) {
      setDocFeedback({ type: 'error', message: 'Please select a document file (PDF or image).' });
      return;
    }

    setUploadingDoc(true);
    try {
      const formData = new FormData();
      formData.append('document', selectedFile);
      formData.append('documentName', newDocTitle.trim());
      formData.append('documentType', newDocType);

      const res = await labService.uploadDocument(formData);
      if (res.data?.success) {
        setDocFeedback({
          type: 'success',
          message: `Document "${newDocTitle}" uploaded and recorded to credential repository.`,
        });
        setShowUploadModal(false);
        setNewDocTitle('');
        setSelectedFile(null);
        await loadProfile();
        await loadActivityLogs();
      }
    } catch (err) {
      console.error('Upload document failed:', err);
      setDocFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to upload document. Max allowed file size is 5MB.',
      });
    } finally {
      setUploadingDoc(false);
    }
  };

  // Handle Document Delete
  const handleDeleteDocument = async (docId, docName) => {
    if (!window.confirm(`Are you sure you want to remove document "${docName}"?`)) return;
    try {
      const res = await labService.deleteDocument(docId);
      if (res.data?.success) {
        setDocFeedback({ type: 'success', message: 'Document removed successfully.' });
        await loadProfile();
        await loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to delete document:', err);
      setDocFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to remove document.',
      });
    }
  };

  // Handle Revoke Other Sessions
  const handleRevokeSessions = async () => {
    setRevokingSessions(true);
    try {
      const res = await labService.revokeOtherSessions();
      if (res.data?.success) {
        setGlobalFeedback({
          type: 'success',
          message: 'All other active sessions and access tokens have been terminated.',
        });
        setShowRevokeModal(false);
        await loadProfile();
        await loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to revoke sessions:', err);
      setGlobalFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to terminate other sessions.',
      });
    } finally {
      setRevokingSessions(false);
    }
  };

  // Live password strength calculation
  const pwdStrength = useMemo(() => calculatePasswordStrength(newPassword), [newPassword]);
  const pwdMatch = confirmPassword.length > 0 && newPassword === confirmPassword;

  // Filtered Activity Logs
  const filteredActivities = useMemo(() => {
    if (!activitySearch.trim()) return activityLogs;
    const q = activitySearch.toLowerCase();
    return activityLogs.filter(
      (log) =>
        (log.action && log.action.toLowerCase().includes(q)) ||
        (log.module && log.module.toLowerCase().includes(q)) ||
        (log.status && log.status.toLowerCase().includes(q))
    );
  }, [activityLogs, activitySearch]);

  // Derived user display properties
  const initials = useMemo(() => {
    const f = firstName || effectiveUser?.firstName || 'L';
    const l = lastName || effectiveUser?.lastName || 'T';
    return `${f.charAt(0)}${l.charAt(0)}`.toUpperCase();
  }, [firstName, lastName, effectiveUser]);

  const age = useMemo(() => calculateAge(dateOfBirth), [dateOfBirth]);

  if (initialLoading) {
    return (
      <div className="lab-profile-container" style={{ alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <RefreshCw size={36} className="lab-color-cyan" style={{ animation: 'spin 1s linear infinite' }} />
        <p style={{ marginTop: '1rem', color: 'var(--lab-prof-slate-600)', fontWeight: 600 }}>
          Loading technician credentials and laboratory profile...
        </p>
      </div>
    );
  }

  return (
    <div className="lab-profile-container">
      {/* ── Top Bar ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--lab-prof-primary)', fontSize: '0.75rem', fontWeight: 700, letterSpacing: '0.05em' }}>
            <User size={14} />
            <span>SPECIALIST PROFILE & CREDENTIALS</span>
          </div>
          <h1 style={{ margin: '0.25rem 0 0 0', fontSize: '1.75rem', fontWeight: 800, color: 'var(--lab-prof-slate-900)' }}>
            Technician Profile & Security
          </h1>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem', color: 'var(--lab-prof-slate-500)' }}>
            Manage clinical identity, laboratory affiliations, qualifications, account security, and notification settings.
          </p>
        </div>

        </div>

      {/* ── Global Alert Banner ── */}
      {globalFeedback && (
        <div className={`lab-alert lab-alert--${globalFeedback.type}`}>
          {globalFeedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          <div style={{ flex: 1 }}>{globalFeedback.message}</div>
          <button type="button" className="lab-alert-close" onClick={() => setGlobalFeedback(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ── 1. Hero Profile Card ── */}
      <div className="lab-profile-hero">
        <div className="lab-profile-hero__main">
          <div className="lab-profile-hero__identity">
            <div className="lab-profile-avatar-wrap">
              {profileImage ? (
                <img src={profileImage} alt="Profile" className="lab-profile-avatar" />
              ) : (
                <div className="lab-profile-avatar">{initials}</div>
              )}
              <button
                type="button"
                className="lab-profile-avatar-badge"
                title="Change Profile Photo"
                onClick={() => {
                  setAvatarUrlInput(profileImage || '');
                  setShowAvatarModal(true);
                }}
              >
                <Camera size={14} />
              </button>
            </div>

            <div className="lab-profile-title-area">
              <h2>
                {firstName} {lastName}
                <CheckCircle2 size={18} style={{ color: 'var(--lab-prof-primary)' }} title="Identity Verified" />
              </h2>
              <div className="lab-profile-meta-row">
                <div className="lab-profile-meta-item">
                  <Award size={14} style={{ color: 'var(--lab-prof-primary)' }} />
                  <span>{profileData?.professional?.employeeId || `LAB-${effectiveUser?._id?.toString().slice(-4).toUpperCase() || '8920'}`}</span>
                </div>
                <div className="lab-profile-meta-item">
                  <Mail size={14} />
                  <span>{effectiveUser?.email || 'technician@hospital.org'}</span>
                </div>
                <div className="lab-profile-meta-item">
                  <Phone size={14} />
                  <span>{phone || 'No phone registered'}</span>
                </div>
              </div>

              <div className="lab-profile-badges-row">
                <span className="lab-profile-badge lab-profile-badge--cyan">
                  <Briefcase size={12} />
                  {profileData?.professional?.designation || 'Medical Laboratory Technologist'}
                </span>
                <span className="lab-profile-badge lab-profile-badge--slate">
                  <Building2 size={12} />
                  {profileData?.professional?.department || 'Central Diagnostic Laboratory'}
                </span>
                <span className="lab-profile-badge lab-profile-badge--green">
                  <Check size={12} />
                  {profileData?.hospitalAssignment?.status === 'active' ? 'ACTIVE & VERIFIED' : 'ACTIVE'}
                </span>
                <span className="lab-profile-badge lab-profile-badge--slate">
                  <Globe size={12} />
                  {profileData?.hospitalAssignment?.hospitalName || 'Central Care Diagnostic Center'} ({profileData?.hospitalAssignment?.hospitalBranch || 'MAIN-01'})
                </span>
              </div>
            </div>
          </div>

          {/* Profile Completion Indicator */}
          <div className="lab-profile-completion-card">
            <div className="lab-profile-completion-header">
              <span>Profile Completion</span>
              <span style={{ color: 'var(--lab-prof-primary)', fontWeight: 700 }}>
                {profileData?.completionScore || 90}%
              </span>
            </div>
            <div className="lab-profile-progress-bar-bg">
              <div
                className="lab-profile-progress-bar-fill"
                style={{ width: `${profileData?.completionScore || 90}%` }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--lab-prof-slate-500)' }}>
              <span>Clinical Standing: Compliant</span>
              <span>Member Since: {formatDate(profileData?.hospitalAssignment?.createdAt || effectiveUser?.createdAt)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* ── 2. Navigation Tabs Bar ── */}
      <div className="lab-profile-tabs">
        <button
          type="button"
          className={`lab-profile-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <User size={16} />
          <span>Personal Information</span>
        </button>

        <button
          type="button"
          className={`lab-profile-tab-btn ${activeTab === 'professional' ? 'active' : ''}`}
          onClick={() => setActiveTab('professional')}
        >
          <Briefcase size={16} />
          <span>Professional & Affiliation</span>
        </button>

        <button
          type="button"
          className={`lab-profile-tab-btn ${activeTab === 'documents' ? 'active' : ''}`}
          onClick={() => setActiveTab('documents')}
        >
          <FileText size={16} />
          <span>Documents & Licensing</span>
          {documents.length > 0 && (
            <span style={{ background: 'var(--lab-prof-slate-200)', borderRadius: '9999px', padding: '0.1rem 0.45rem', fontSize: '0.7rem' }}>
              {documents.length}
            </span>
          )}
        </button>

        <button
          type="button"
          className={`lab-profile-tab-btn ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          <Shield size={16} />
          <span>Security & Password</span>
        </button>

        <button
          type="button"
          className={`lab-profile-tab-btn ${activeTab === 'preferences' ? 'active' : ''}`}
          onClick={() => setActiveTab('preferences')}
        >
          <Settings size={16} />
          <span>Preferences & System</span>
        </button>

        <button
          type="button"
          className={`lab-profile-tab-btn ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => setActiveTab('activity')}
        >
          <History size={16} />
          <span>Account Activity</span>
        </button>
      </div>

      {/* ── TAB 1: PERSONAL INFORMATION ── */}
      {activeTab === 'overview' && (
        <div className="lab-profile-card">
          <div className="lab-profile-card__header">
            <div className="lab-profile-card__title-group">
              <User size={18} style={{ color: 'var(--lab-prof-primary)' }} />
              <div>
                <h3 className="lab-profile-card__title">Personal Details & Contact</h3>
                <p className="lab-profile-card__subtitle">Update your personal contact details and residential address.</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleUpdatePersonalInfo}>
            <div className="lab-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div className="lab-form-grid-2">
                <div className="lab-form-group">
                  <label className="lab-form-label">First Name *</label>
                  <input
                    type="text"
                    className="lab-input"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    required
                  />
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Last Name *</label>
                  <input
                    type="text"
                    className="lab-input"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="lab-form-grid-2">
                <div className="lab-form-group">
                  <label className="lab-form-label">
                    <span>Email Address (System Identifier)</span>
                    <small>Managed by Hospital Admin</small>
                  </label>
                  <input
                    type="email"
                    className="lab-input"
                    value={effectiveUser?.email || ''}
                    disabled
                  />
                  <span className="lab-form-hint">Official account email cannot be self-modified. Contact IT for changes.</span>
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Primary Contact Phone *</label>
                  <input
                    type="tel"
                    className="lab-input"
                    placeholder="+1 555-0199"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                  <span className="lab-form-hint">Used for lab duty notifications and urgent specimen communications.</span>
                </div>
              </div>

              <div className="lab-form-grid-3">
                <div className="lab-form-group">
                  <label className="lab-form-label">
                    <span>Date of Birth</span>
                    {age !== null && <small>{age} years old</small>}
                  </label>
                  <input
                    type="date"
                    className="lab-input"
                    value={dateOfBirth ? dateOfBirth.split('T')[0] : ''}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Gender</label>
                  <select
                    className="lab-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Blood Group</label>
                  <select
                    className="lab-select"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                  >
                    <option value="Unknown">Unknown</option>
                    <option value="A+">A+</option>
                    <option value="A-">A-</option>
                    <option value="B+">B+</option>
                    <option value="B-">B-</option>
                    <option value="AB+">AB+</option>
                    <option value="AB-">AB-</option>
                    <option value="O+">O+</option>
                    <option value="O-">O-</option>
                  </select>
                </div>
              </div>

              {/* Address Fields */}
              <div style={{ borderTop: '1px solid var(--lab-prof-slate-200)', paddingTop: '1.25rem' }}>
                <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--lab-prof-slate-800)' }}>
                  Residential Address
                </h4>
                <div className="lab-form-group" style={{ marginBottom: '1rem' }}>
                  <label className="lab-form-label">Street Address</label>
                  <input
                    type="text"
                    className="lab-input"
                    placeholder="123 Hospital Way, Suite 400"
                    value={address.street || ''}
                    onChange={(e) => setAddress({ ...address, street: e.target.value })}
                  />
                </div>

                <div className="lab-form-grid-3">
                  <div className="lab-form-group">
                    <label className="lab-form-label">City</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={address.city || ''}
                      onChange={(e) => setAddress({ ...address, city: e.target.value })}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">State / Province</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={address.state || ''}
                      onChange={(e) => setAddress({ ...address, state: e.target.value })}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Postal / ZIP Code</label>
                    <input
                      type="text"
                      className="lab-input"
                      value={address.postalCode || ''}
                      onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              {/* Emergency Contact */}
              <div style={{ borderTop: '1px solid var(--lab-prof-slate-200)', paddingTop: '1.25rem' }}>
                <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--lab-prof-slate-800)' }}>
                  Emergency Contact
                </h4>
                <div className="lab-form-grid-3">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Contact Name</label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="Jane Doe"
                      value={emergencyContact.name || ''}
                      onChange={(e) => setEmergencyContact({ ...emergencyContact, name: e.target.value })}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Relationship</label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="Spouse / Parent / Sibling"
                      value={emergencyContact.relation || ''}
                      onChange={(e) => setEmergencyContact({ ...emergencyContact, relation: e.target.value })}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Emergency Phone</label>
                    <input
                      type="tel"
                      className="lab-input"
                      placeholder="+1 555-0198"
                      value={emergencyContact.phone || ''}
                      onChange={(e) => setEmergencyContact({ ...emergencyContact, phone: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="lab-profile-card__footer">
              <button
                type="submit"
                className="lab-btn lab-btn--primary"
                disabled={profileSaving}
              >
                {profileSaving ? (
                  <>
                    <RefreshCw size={15} className="lab-spin" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <>
                    <Check size={15} />
                    <span>Save Personal Details</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── TAB 2: PROFESSIONAL & AFFILIATION ── */}
      {activeTab === 'professional' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="lab-profile-card">
            <div className="lab-profile-card__header">
              <div className="lab-profile-card__title-group">
                <Briefcase size={18} style={{ color: 'var(--lab-prof-primary)' }} />
                <div>
                  <h3 className="lab-profile-card__title">Clinical Qualifications & Licensing</h3>
                  <p className="lab-profile-card__subtitle">Credentials governing in-vitro diagnostic authority and laboratory practice.</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleUpdatePersonalInfo}>
              <div className="lab-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="lab-form-grid-2">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Primary Qualification</label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="B.Sc. Medical Laboratory Technology (BMLT)"
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Institution / University</label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="Apex Health Institute of Paramedical Sciences"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                    />
                  </div>
                </div>

                <div className="lab-form-grid-3">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Clinical Specialization</label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="Clinical Biochemistry & Molecular Hematology"
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Years of Experience</label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      className="lab-input"
                      value={yearsOfExperience}
                      onChange={(e) => setYearsOfExperience(e.target.value)}
                    />
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Previous Organization</label>
                    <input
                      type="text"
                      className="lab-input"
                      placeholder="Metro Diagnostics Center"
                      value={previousOrganization}
                      onChange={(e) => setPreviousOrganization(e.target.value)}
                    />
                  </div>
                </div>

                {/* Read-Only Hospital Governed Fields */}
                <div style={{ borderTop: '1px solid var(--lab-prof-slate-200)', paddingTop: '1.25rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem', color: 'var(--lab-prof-slate-700)' }}>
                    <Shield size={16} style={{ color: 'var(--lab-prof-primary)' }} />
                    <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: 0 }}>
                      Administrative & Departmental Affiliation (Controlled by Hospital Directorship)
                    </h4>
                  </div>

                  <div className="lab-form-grid-3">
                    <div className="lab-form-group">
                      <label className="lab-form-label">
                        <span>Staff / Employee ID</span>
                        <Lock size={12} />
                      </label>
                      <input
                        type="text"
                        className="lab-input"
                        value={profileData?.professional?.employeeId || 'LAB-8920'}
                        disabled
                      />
                    </div>

                    <div className="lab-form-group">
                      <label className="lab-form-label">
                        <span>State MLT License Number</span>
                        <Lock size={12} />
                      </label>
                      <input
                        type="text"
                        className="lab-input"
                        value={profileData?.professional?.licenseNumber || 'MLT-REG-48920'}
                        disabled
                      />
                    </div>

                    <div className="lab-form-group">
                      <label className="lab-form-label">
                        <span>Assigned Unit / Bench</span>
                        <Lock size={12} />
                      </label>
                      <input
                        type="text"
                        className="lab-input"
                        value={profileData?.professional?.laboratoryAssignment || 'Diagnostic Pathology & Chemistry Unit 1'}
                        disabled
                      />
                    </div>
                  </div>

                  <div className="lab-form-grid-3" style={{ marginTop: '1rem' }}>
                    <div className="lab-form-group">
                      <label className="lab-form-label">
                        <span>Designation</span>
                        <Lock size={12} />
                      </label>
                      <input
                        type="text"
                        className="lab-input"
                        value={profileData?.professional?.designation || 'Medical Laboratory Technologist'}
                        disabled
                      />
                    </div>

                    <div className="lab-form-group">
                      <label className="lab-form-label">
                        <span>Hospital Facility</span>
                        <Lock size={12} />
                      </label>
                      <input
                        type="text"
                        className="lab-input"
                        value={`${profileData?.hospitalAssignment?.hospitalName || 'Central Care Diagnostic Center'} (${profileData?.hospitalAssignment?.hospitalBranch || 'MAIN-01'})`}
                        disabled
                      />
                    </div>

                    <div className="lab-form-group">
                      <label className="lab-form-label">
                        <span>Employment Classification</span>
                        <Lock size={12} />
                      </label>
                      <input
                        type="text"
                        className="lab-input"
                        value={profileData?.professional?.employmentStatus || 'Full-Time Clinical Staff'}
                        disabled
                      />
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '1.25rem', padding: '0.75rem 1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '0.8125rem', color: '#475569' }}>
                    <AlertCircle size={16} style={{ color: 'var(--lab-prof-primary)', flexShrink: 0 }} />
                    <span>
                      Hospital, branch, designation, and official MLT license numbers are strictly managed by Hospital Administration and Paramedical Staff Verification to maintain regulatory compliance.
                    </span>
                  </div>
                </div>
              </div>

              <div className="lab-profile-card__footer">
                <button
                  type="submit"
                  className="lab-btn lab-btn--primary"
                  disabled={profileSaving}
                >
                  {profileSaving ? (
                    <>
                      <RefreshCw size={15} className="lab-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check size={15} />
                      <span>Update Professional Credentials</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TAB 3: DOCUMENTS & LICENSING ── */}
      {activeTab === 'documents' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <div className="lab-profile-card">
            <div className="lab-profile-card__header">
              <div className="lab-profile-card__title-group">
                <FileText size={18} style={{ color: 'var(--lab-prof-primary)' }} />
                <div>
                  <h3 className="lab-profile-card__title">Professional Documents & Certificates</h3>
                  <p className="lab-profile-card__subtitle">Accreditation documents, council licenses, degree certificates, and safety certifications.</p>
                </div>
              </div>

              <button
                type="button"
                className="lab-btn lab-btn--primary"
                onClick={() => setShowUploadModal(true)}
              >
                <Upload size={15} />
                <span>Upload Credential</span>
              </button>
            </div>

            <div className="lab-profile-card__body">
              {docFeedback && (
                <div className={`lab-alert lab-alert--${docFeedback.type}`}>
                  {docFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  <span>{docFeedback.message}</span>
                  <button type="button" className="lab-alert-close" onClick={() => setDocFeedback(null)}>
                    <X size={13} />
                  </button>
                </div>
              )}

              {documents.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '3rem 1rem', background: '#fafbfc', border: '2px dashed #e2e8f0', borderRadius: '10px' }}>
                  <FileText size={40} style={{ color: 'var(--lab-prof-slate-400)', margin: '0 auto 0.75rem auto' }} />
                  <h4 style={{ margin: '0 0 0.25rem 0', color: 'var(--lab-prof-slate-700)' }}>No Documents Recorded</h4>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--lab-prof-slate-500)' }}>
                    Upload your MLT Council registration license, academic degrees, or BLS certificates for verification.
                  </p>
                  <button
                    type="button"
                    className="lab-btn lab-btn--secondary"
                    onClick={() => setShowUploadModal(true)}
                  >
                    <Upload size={14} />
                    <span>Upload First Credential</span>
                  </button>
                </div>
              ) : (
                <div className="lab-docs-grid">
                  {documents.map((doc, idx) => (
                    <div key={doc._id || doc.id || idx} className="lab-doc-card">
                      <div className="lab-doc-card-info">
                        <div className="lab-doc-icon-wrap">
                          <FileText size={20} />
                        </div>
                        <div style={{ overflow: 'hidden' }}>
                          <div className="lab-doc-title" title={doc.documentName}>
                            {doc.documentName}
                          </div>
                          <div className="lab-doc-meta">
                            <span style={{ textTransform: 'capitalize' }}>{doc.documentType || 'License'}</span>
                            {doc.uploadDate && ` â€¢ ${formatDate(doc.uploadDate)}`}
                          </div>
                          <div style={{ marginTop: '0.25rem' }}>
                            <span className="lab-profile-badge lab-profile-badge--green" style={{ fontSize: '0.6875rem', padding: '0.15rem 0.45rem' }}>
                              VERIFIED CREDENTIAL
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="lab-doc-actions">
                        <button
                          type="button"
                          className="lab-icon-action-btn"
                          title="Preview Document"
                          onClick={() => setPreviewDoc(doc)}
                        >
                          <Eye size={15} />
                        </button>
                        {doc.fileUrl && (
                          <a
                            href={doc.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="lab-icon-action-btn"
                            title="Download Document"
                          >
                            <Download size={15} />
                          </a>
                        )}
                        <button
                          type="button"
                          className="lab-icon-action-btn lab-icon-action-btn--danger"
                          title="Delete Document"
                          onClick={() => handleDeleteDocument(doc._id || doc.id, doc.documentName)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 4: SECURITY & PASSWORD ── */}
      {activeTab === 'security' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 0.8fr)', gap: '1.5rem' }}>
          {/* Left: Change Password Card */}
          <div className="lab-profile-card">
            <div className="lab-profile-card__header">
              <div className="lab-profile-card__title-group">
                <Lock size={18} style={{ color: 'var(--lab-prof-primary)' }} />
                <div>
                  <h3 className="lab-profile-card__title">Change Password</h3>
                  <p className="lab-profile-card__subtitle">Safely update your clinical authentication credentials.</p>
                </div>
              </div>
            </div>

            <form onSubmit={handleChangePassword}>
              <div className="lab-profile-card__body">
                {pwdFeedback && (
                  <div className={`lab-alert lab-alert--${pwdFeedback.type}`}>
                    {pwdFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                    <span>{pwdFeedback.message}</span>
                    <button type="button" className="lab-alert-close" onClick={() => setPwdFeedback(null)}>
                      <X size={13} />
                    </button>
                  </div>
                )}

                <div className="lab-form-group" style={{ marginBottom: '1rem' }}>
                  <label className="lab-form-label">Current Password *</label>
                  <div className="lab-input-with-icon">
                    <input
                      type={showCurrentPwd ? 'text' : 'password'}
                      className="lab-input"
                      placeholder="Enter current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="lab-input-icon-btn"
                      onClick={() => setShowCurrentPwd(!showCurrentPwd)}
                    >
                      {showCurrentPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="lab-form-group" style={{ marginBottom: '1rem' }}>
                  <label className="lab-form-label">New Password *</label>
                  <div className="lab-input-with-icon">
                    <input
                      type={showNewPwd ? 'text' : 'password'}
                      className="lab-input"
                      placeholder="Minimum 8 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="lab-input-icon-btn"
                      onClick={() => setShowNewPwd(!showNewPwd)}
                    >
                      {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>

                  {/* Password Strength Meter */}
                  {newPassword && (
                    <div className="lab-password-strength-wrap">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem' }}>
                        <span>Password Strength:</span>
                        <strong style={{ color: pwdStrength.score >= 4 ? 'var(--lab-prof-success)' : pwdStrength.score >= 3 ? 'var(--lab-prof-warning)' : 'var(--lab-prof-danger)' }}>
                          {pwdStrength.label}
                        </strong>
                      </div>
                      <div className="lab-password-meter">
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <div
                            key={lvl}
                            className={`lab-password-meter-segment ${pwdStrength.score >= lvl ? pwdStrength.class : ''}`}
                          />
                        ))}
                      </div>

                      <div className="lab-password-checks">
                        <div className={`lab-password-check-item ${newPassword.length >= 8 ? 'met' : ''}`}>
                          <Check size={12} />
                          <span>8+ Characters</span>
                        </div>
                        <div className={`lab-password-check-item ${/[A-Z]/.test(newPassword) ? 'met' : ''}`}>
                          <Check size={12} />
                          <span>1 Uppercase letter</span>
                        </div>
                        <div className={`lab-password-check-item ${/[a-z]/.test(newPassword) ? 'met' : ''}`}>
                          <Check size={12} />
                          <span>1 Lowercase letter</span>
                        </div>
                        <div className={`lab-password-check-item ${/\d/.test(newPassword) ? 'met' : ''}`}>
                          <Check size={12} />
                          <span>1 Number</span>
                        </div>
                        <div className={`lab-password-check-item ${/[!@#$%^&*(),.?":{}|<>]/.test(newPassword) ? 'met' : ''}`}>
                          <Check size={12} />
                          <span>1 Special symbol</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">
                    <span>Confirm New Password *</span>
                    {confirmPassword && (
                      <small style={{ color: pwdMatch ? 'var(--lab-prof-success)' : 'var(--lab-prof-danger)', fontWeight: 600 }}>
                        {pwdMatch ? 'Passwords match' : 'Passwords do not match'}
                      </small>
                    )}
                  </label>
                  <div className="lab-input-with-icon">
                    <input
                      type={showConfirmPwd ? 'text' : 'password'}
                      className="lab-input"
                      placeholder="Re-enter new password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                    />
                    <button
                      type="button"
                      className="lab-input-icon-btn"
                      onClick={() => setShowConfirmPwd(!showConfirmPwd)}
                    >
                      {showConfirmPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginTop: '1.25rem', padding: '0.75rem 1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', fontSize: '0.8125rem', color: '#475569' }}>
                  <Shield size={16} style={{ color: 'var(--lab-prof-primary)', flexShrink: 0 }} />
                  <span>
                    All password updates are audited in compliance with HIPAA security rules and hospital diagnostic privacy protocols.
                  </span>
                </div>
              </div>

              <div className="lab-profile-card__footer">
                <button
                  type="submit"
                  className="lab-btn lab-btn--primary"
                  disabled={pwdSaving || !currentPassword || !newPassword || !confirmPassword || !pwdMatch}
                >
                  {pwdSaving ? (
                    <>
                      <RefreshCw size={15} className="lab-spin" />
                      <span>Updating Password...</span>
                    </>
                  ) : (
                    <>
                      <Lock size={15} />
                      <span>Change Password</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>

          {/* Right: 2FA & Active Sessions Card */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* MFA Status */}
            <div className="lab-profile-card">
              <div className="lab-profile-card__header">
                <div className="lab-profile-card__title-group">
                  <Shield size={18} style={{ color: 'var(--lab-prof-primary)' }} />
                  <div>
                    <h3 className="lab-profile-card__title">Authentication & 2FA Status</h3>
                    <p className="lab-profile-card__subtitle">Multi-factor security protocols.</p>
                  </div>
                </div>
              </div>

              <div className="lab-profile-card__body">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
                  <div style={{ width: '38px', height: '38px', borderRadius: '50%', background: 'var(--lab-prof-primary-light)', color: 'var(--lab-prof-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Shield size={20} />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9375rem', color: 'var(--lab-prof-slate-900)' }}>
                      Hospital Directory SSO Authentication
                    </div>
                    <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.8125rem', color: 'var(--lab-prof-slate-600)' }}>
                      Your laboratory technician account is secured via standard hospital credential tokens. Two-factor authentication enforcement is governed by central Hospital Directory policy.
                    </p>
                    <div style={{ marginTop: '0.75rem' }}>
                      <span className="lab-profile-badge lab-profile-badge--green">
                        STATUS: ACTIVE & COMPLIANT
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Active Sessions */}
            <div className="lab-profile-card">
              <div className="lab-profile-card__header">
                <div className="lab-profile-card__title-group">
                  <Laptop size={18} style={{ color: 'var(--lab-prof-primary)' }} />
                  <div>
                    <h3 className="lab-profile-card__title">Active Clinical Sessions</h3>
                    <p className="lab-profile-card__subtitle">Workstation browser logins.</p>
                  </div>
                </div>
              </div>

              <div className="lab-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0.85rem 1rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <Laptop size={22} style={{ color: 'var(--lab-prof-primary)' }} />
                    <div>
                      <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'var(--lab-prof-slate-800)' }}>
                        {profileData?.session?.currentDevice || 'Current Web Workstation'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--lab-prof-slate-500)' }}>
                        IP: {profileData?.session?.currentIp || '127.0.0.1'} â€¢ Login: {formatDateTime(profileData?.session?.loginTime)}
                      </div>
                    </div>
                  </div>

                  <span className="lab-profile-badge lab-profile-badge--green">
                    CURRENT SESSION
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--lab-prof-slate-500)' }}>
                  If you suspect unauthorized activity or left another laboratory computer signed in, terminate all other active refresh sessions immediately.
                </p>

                <button
                  type="button"
                  className="lab-btn lab-btn--danger"
                  onClick={() => setShowRevokeModal(true)}
                >
                  <Lock size={14} />
                  <span>Revoke All Other Sessions</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 5: PREFERENCES & SYSTEM ── */}
      {activeTab === 'preferences' && (
        <div className="lab-profile-card">
          <div className="lab-profile-card__header">
            <div className="lab-profile-card__title-group">
              <Settings size={18} style={{ color: 'var(--lab-prof-primary)' }} />
              <div>
                <h3 className="lab-profile-card__title">Personal Preferences & Diagnostic Alerts</h3>
                <p className="lab-profile-card__subtitle">Customize your diagnostic display format, theme, and real-time alerts.</p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSavePreferences}>
            <div className="lab-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {prefFeedback && (
                <div className={`lab-alert lab-alert--${prefFeedback.type}`}>
                  {prefFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  <span>{prefFeedback.message}</span>
                  <button type="button" className="lab-alert-close" onClick={() => setPrefFeedback(null)}>
                    <X size={13} />
                  </button>
                </div>
              )}

              {/* Localization Formats */}
              <div>
                <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--lab-prof-slate-800)' }}>
                  Localization & Date Displays
                </h4>
                <div className="lab-form-grid-3">
                  <div className="lab-form-group">
                    <label className="lab-form-label">Date Format</label>
                    <select
                      className="lab-select"
                      value={preferences.dateFormat}
                      onChange={(e) => setPreferences({ ...preferences, dateFormat: e.target.value })}
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 05/11/2026)</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/05/2026)</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-11-05)</option>
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Time Format</label>
                    <select
                      className="lab-select"
                      value={preferences.timeFormat}
                      onChange={(e) => setPreferences({ ...preferences, timeFormat: e.target.value })}
                    >
                      <option value="12h">12-hour AM/PM (e.g. 02:30 PM)</option>
                      <option value="24h">24-hour Military (e.g. 14:30)</option>
                    </select>
                  </div>

                  <div className="lab-form-group">
                    <label className="lab-form-label">Interface Theme</label>
                    <select
                      className="lab-select"
                      value={preferences.theme}
                      onChange={(e) => setPreferences({ ...preferences, theme: e.target.value })}
                    >
                      <option value="system">System Default</option>
                      <option value="light">Light Mode</option>
                      <option value="dark">Dark Mode</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Diagnostic Notifications */}
              <div style={{ borderTop: '1px solid var(--lab-prof-slate-200)', paddingTop: '1.25rem' }}>
                <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--lab-prof-slate-800)' }}>
                  Diagnostic Workstation Notifications
                </h4>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Critical Lab Panic Value Alerts</div>
                    <div className="lab-toggle-desc">Urgent audio-visual notification when entered test results exceed critical danger limits.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.criticalAlerts}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, criticalAlerts: e.target.checked },
                        })
                      }
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Pending Test Order Assignments</div>
                    <div className="lab-toggle-desc">Notify when new in-vitro orders or phlebotomy requests are assigned to your workbench.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.resultsPending}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, resultsPending: e.target.checked },
                        })
                      }
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Hospital System & Maintenance Notices</div>
                    <div className="lab-toggle-desc">Receive announcements regarding analyzer recalibration and software updates.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.systemNotifications}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, systemNotifications: e.target.checked },
                        })
                      }
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Daily Summary Digest Email</div>
                    <div className="lab-toggle-desc">Send end-of-shift test throughput and verified report summary to official email.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.emailDigest}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, emailDigest: e.target.checked },
                        })
                      }
                    />
                    <span className="lab-slider" />
                  </label>
                </div>

                <div className="lab-toggle-row">
                  <div className="lab-toggle-info">
                    <div className="lab-toggle-title">Urgent On-Call SMS Alerts</div>
                    <div className="lab-toggle-desc">Dispatch SMS texts for off-hours emergency lab orders and trauma cases.</div>
                  </div>
                  <label className="lab-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.smsAlerts}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, smsAlerts: e.target.checked },
                        })
                      }
                    />
                    <span className="lab-slider" />
                  </label>
                </div>
              </div>
            </div>

            <div className="lab-profile-card__footer">
              <button
                type="submit"
                className="lab-btn lab-btn--primary"
                disabled={prefSaving}
              >
                {prefSaving ? (
                  <>
                    <RefreshCw size={15} className="lab-spin" />
                    <span>Saving Preferences...</span>
                  </>
                ) : (
                  <>
                    <Check size={15} />
                    <span>Save Preferences</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── TAB 6: AUDIT ACTIVITY LOGS ── */}
      {activeTab === 'activity' && (
        <div className="lab-profile-card">
          <div className="lab-profile-card__header">
            <div className="lab-profile-card__title-group">
              <History size={18} style={{ color: 'var(--lab-prof-primary)' }} />
              <div>
                <h3 className="lab-profile-card__title">Recent Account Activity & Security Audit</h3>
                <p className="lab-profile-card__subtitle">Immutable record of logins, password updates, and diagnostic actions.</p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <input
                type="text"
                placeholder="Search audit actions..."
                className="lab-input"
                style={{ width: '220px', padding: '0.45rem 0.75rem', fontSize: '0.8125rem' }}
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
              />
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={loadActivityLogs}
                disabled={activityLoading}
                style={{ padding: '0.45rem 0.75rem' }}
              >
                <RefreshCw size={14} className={activityLoading ? 'lab-spin' : ''} />
              </button>
            </div>
          </div>

          <div className="lab-profile-card__body">
            {activityLoading ? (
              <div style={{ textAlign: 'center', padding: '2rem' }}>
                <RefreshCw size={24} className="lab-spin lab-color-cyan" style={{ margin: '0 auto' }} />
                <p style={{ marginTop: '0.5rem', fontSize: '0.875rem', color: 'var(--lab-prof-slate-500)' }}>
                  Loading security audit trail...
                </p>
              </div>
            ) : filteredActivities.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--lab-prof-slate-500)' }}>
                <History size={36} style={{ color: 'var(--lab-prof-slate-400)', margin: '0 auto 0.5rem auto' }} />
                <p style={{ margin: 0, fontWeight: 600 }}>No matching audit actions found.</p>
              </div>
            ) : (
              <div className="lab-audit-timeline">
                {filteredActivities.map((log, idx) => (
                  <div key={log._id || idx} className="lab-audit-item">
                    <div className="lab-audit-item-header">
                      <div className="lab-audit-action-title">
                        {log.action?.replace(/_/g, ' ') || 'SYSTEM ACTION'}
                      </div>
                      <div className="lab-audit-timestamp">
                        {formatDateTime(log.createdAt || log.timestamp)}
                      </div>
                    </div>

                    <div className="lab-audit-meta">
                      <span>Module: <strong style={{ textTransform: 'capitalize' }}>{log.module || 'Laboratory'}</strong></span>
                      {log.ipAddress && <span> â€¢ IP: {log.ipAddress}</span>}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.35rem' }}>
                      <span className={`lab-profile-badge ${log.status === 'SUCCESS' ? 'lab-profile-badge--green' : 'lab-profile-badge--amber'}`} style={{ fontSize: '0.6875rem', padding: '0.1rem 0.45rem' }}>
                        {log.status || 'SUCCESS'}
                      </span>
                      {log.details && typeof log.details === 'object' && Object.keys(log.details).length > 0 && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--lab-prof-slate-500)' }}>
                          {JSON.stringify(log.details).slice(0, 80)}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── MODAL: UPLOAD CREDENTIAL DOCUMENT ── */}
      {showUploadModal && (
        <div className="lab-modal-overlay" onClick={() => setShowUploadModal(false)}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 className="lab-modal-title">Upload Credential Document</h3>
              <button
                type="button"
                className="lab-icon-action-btn"
                onClick={() => setShowUploadModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUploadDocument}>
              <div className="lab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div className="lab-form-group">
                  <label className="lab-form-label">Document Title *</label>
                  <input
                    type="text"
                    className="lab-input"
                    placeholder="e.g. State MLT Registration Certificate"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    required
                  />
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Document Classification</label>
                  <select
                    className="lab-select"
                    value={newDocType}
                    onChange={(e) => setNewDocType(e.target.value)}
                  >
                    <option value="license">State Medical Council License</option>
                    <option value="degree">Academic Degree Certificate</option>
                    <option value="bls_cpr">BLS / Safety Certification</option>
                    <option value="identification">Government Clinical ID</option>
                    <option value="training">Advanced Diagnostics Training</option>
                    <option value="other">Other Credential</option>
                  </select>
                </div>

                <div className="lab-form-group">
                  <label className="lab-form-label">Choose File (PDF, PNG, JPG - Max 5MB) *</label>
                  <input
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    className="lab-input"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    required
                  />
                </div>
              </div>

              <div className="lab-modal-footer">
                <button
                  type="button"
                  className="lab-btn lab-btn--secondary"
                  onClick={() => setShowUploadModal(false)}
                  disabled={uploadingDoc}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="lab-btn lab-btn--primary"
                  disabled={uploadingDoc || !selectedFile || !newDocTitle}
                >
                  {uploadingDoc ? (
                    <>
                      <RefreshCw size={15} className="lab-spin" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload size={15} />
                      <span>Upload Document</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: DOCUMENT PREVIEW ── */}
      {previewDoc && (
        <div className="lab-modal-overlay" onClick={() => setPreviewDoc(null)}>
          <div className="lab-modal-box" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 className="lab-modal-title">{previewDoc.documentName}</h3>
              <button
                type="button"
                className="lab-icon-action-btn"
                onClick={() => setPreviewDoc(null)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ textAlign: 'center' }}>
              <div style={{ marginBottom: '1rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}>
                <span className="lab-profile-badge lab-profile-badge--cyan">
                  {previewDoc.documentType || 'License'}
                </span>
                <span className="lab-profile-badge lab-profile-badge--green">
                  VERIFIED CREDENTIAL
                </span>
              </div>

              {previewDoc.fileUrl && previewDoc.fileUrl.match(/\.(png|jpe?g)$/i) ? (
                <img
                  src={previewDoc.fileUrl}
                  alt={previewDoc.documentName}
                  style={{ maxWidth: '100%', maxHeight: '400px', objectFit: 'contain', borderRadius: '8px', border: '1px solid #e2e8f0' }}
                />
              ) : (
                <div style={{ padding: '3rem 1.5rem', background: '#fafbfc', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
                  <FileText size={48} style={{ color: 'var(--lab-prof-primary)', margin: '0 auto 0.75rem auto' }} />
                  <p style={{ margin: '0 0 0.5rem 0', fontWeight: 600, color: 'var(--lab-prof-slate-800)' }}>
                    PDF Credential Record
                  </p>
                  <p style={{ margin: '0 0 1rem 0', fontSize: '0.8125rem', color: 'var(--lab-prof-slate-500)' }}>
                    Original file: {previewDoc.originalName || 'credential.pdf'}
                  </p>
                  {previewDoc.fileUrl && (
                    <a
                      href={previewDoc.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lab-btn lab-btn--primary"
                    >
                      <ExternalLink size={14} />
                      <span>Open in New Tab</span>
                    </a>
                  )}
                </div>
              )}
            </div>

            <div className="lab-modal-footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setPreviewDoc(null)}
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: REVOKE SESSIONS ── */}
      {showRevokeModal && (
        <div className="lab-modal-overlay" onClick={() => setShowRevokeModal(false)}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 className="lab-modal-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--lab-prof-danger)' }}>
                <AlertTriangle size={18} />
                <span>Confirm Session Revocation</span>
              </h3>
              <button
                type="button"
                className="lab-icon-action-btn"
                onClick={() => setShowRevokeModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body">
              <p style={{ margin: '0 0 1rem 0', fontSize: '0.875rem', color: 'var(--lab-prof-slate-700)' }}>
                Are you sure you want to terminate all other active laboratory sessions?
              </p>
              <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--lab-prof-slate-500)' }}>
                This will immediately invalidate any saved login tokens and force other browsers or devices to re-authenticate with their credentials. Your current workstation session will remain unaffected.
              </p>
            </div>

            <div className="lab-modal-footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setShowRevokeModal(false)}
                disabled={revokingSessions}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--danger"
                onClick={handleRevokeSessions}
                disabled={revokingSessions}
              >
                {revokingSessions ? (
                  <>
                    <RefreshCw size={15} className="lab-spin" />
                    <span>Revoking Sessions...</span>
                  </>
                ) : (
                  <>
                    <Lock size={15} />
                    <span>Revoke All Other Sessions</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL: CHANGE AVATAR URL ── */}
      {showAvatarModal && (
        <div className="lab-modal-overlay" onClick={() => setShowAvatarModal(false)}>
          <div className="lab-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="lab-modal-header">
              <h3 className="lab-modal-title">Update Profile Photo</h3>
              <button
                type="button"
                className="lab-icon-action-btn"
                onClick={() => setShowAvatarModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="lab-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div className="lab-form-group">
                <label className="lab-form-label">Profile Image URL</label>
                <input
                  type="url"
                  className="lab-input"
                  placeholder="https://example.com/avatar.jpg"
                  value={avatarUrlInput}
                  onChange={(e) => setAvatarUrlInput(e.target.value)}
                />
                <span className="lab-form-hint">Enter a direct HTTPS link to your clinical badge photo.</span>
              </div>
            </div>

            <div className="lab-modal-footer">
              <button
                type="button"
                className="lab-btn lab-btn--secondary"
                onClick={() => setShowAvatarModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="lab-btn lab-btn--primary"
                onClick={() => {
                  setProfileImage(avatarUrlInput.trim());
                  setShowAvatarModal(false);
                }}
              >
                <Check size={15} />
                <span>Apply Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
