/**
 * Radiology Staff Profile & Credentials Workstation
 * 
 * Complete, production-grade profile management for Radiology & Imaging staff:
 * 1. Profile Hero Overview Card (avatar, role badge, department, hospital, branch, completion score)
 * 2. Personal Information Form (with field-level validation, live sync & emergency contact)
 * 3. Professional Information & Affiliation (read-only RBAC credentials and hospital assignment)
 * 4. Account Security & Password Management (HIPAA complexity meter, current password validation)
 * 5. Active Session Inspection & Remote Session Revocation
 * 6. Notification & Localization Preferences (with locked mandatory critical findings)
 * 7. Real Audit Activity & Security Timeline
 * 8. Profile Photo Upload, Preview & Removal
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
  Settings,
  History,
  Eye,
  EyeOff,
  RefreshCw,
  Upload,
  Trash2,
  Phone,
  Mail,
  Building2,
  Award,
  Check,
  Laptop,
  Globe,
  AlertCircle,
  Camera,
  Save,
} from 'lucide-react';
import { radiologyService } from '../../../services/radiology.service';
import { useAuth } from '../../../context/useAuth';
import './RadiologyProfileTab.css';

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

export default function RadiologyProfileTab({ user: propUser }) {
  const { user: authUser, updateUser } = useAuth();
  const effectiveUser = authUser || propUser;

  // Active Tab View
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'professional' | 'security' | 'preferences' | 'activity'

  // Loading States
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [pwdSaving, setPwdSaving] = useState(false);
  const [prefSaving, setPrefSaving] = useState(false);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [revokingSessions, setRevokingSessions] = useState(false);

  // Profile Data State
  const [profileData, setProfileData] = useState(null);

  // Alerts & Feedback
  const [globalFeedback, setGlobalFeedback] = useState(null);
  const [pwdFeedback, setPwdFeedback] = useState(null);
  const [prefFeedback, setPrefFeedback] = useState(null);

  // ── Personal Info Form Fields ──
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [alternatePhone, setAlternatePhone] = useState('');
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

  // ── Professional Fields ──
  const [qualification, setQualification] = useState('');
  const [institution, setInstitution] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState(0);
  const [licenseNumber, setLicenseNumber] = useState('');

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
      criticalFindings: true,
      studyAssignments: true,
      reportVerification: true,
      emailAlerts: true,
      smsAlerts: false,
      inAppAlerts: true,
    },
  });

  // ── Audit Activity Logs ──
  const [activityLogs, setActivityLogs] = useState([]);
  const [activitySearch, setActivitySearch] = useState('');
  const [activityLoading, setActivityLoading] = useState(false);

  // ── Session Revocation Modal ──
  const [showRevokeModal, setShowRevokeModal] = useState(false);

  // ── Photo Upload Modal ──
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  // Fetch Full Profile from Server
  const loadProfile = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const res = await radiologyService.getProfile();
      const d = res?.data?.data || res?.data;
      if ((res?.success || res?.data?.success) && d) {
        setProfileData(d);

        // Populate Personal Fields
        setFirstName(d.personal.firstName || '');
        setLastName(d.personal.lastName || '');
        setPhone(d.personal.phone || '');
        setAlternatePhone(d.personal.alternatePhone || '');
        setDateOfBirth(d.personal.dateOfBirth ? String(d.personal.dateOfBirth).split('T')[0] : '');
        setGender(d.personal.gender || 'prefer_not_to_say');
        setBloodGroup(d.personal.bloodGroup || 'Unknown');
        setProfileImage(d.personal.profileImage || '');
        setAddress(d.personal.address || { street: '', city: '', state: '', postalCode: '', country: '' });
        setEmergencyContact(d.personal.emergencyContact || { name: '', relation: '', phone: '' });

        // Populate Professional Credentials
        setQualification(d.professional.qualification || '');
        setInstitution(d.professional.institution || '');
        setYearsOfExperience(d.professional.yearsOfExperience || 0);
        setLicenseNumber(d.professional.licenseNumber || '');

        // Populate Preferences
        if (d.preferences) {
          setPreferences({
            theme: d.preferences.theme || 'system',
            dateFormat: d.preferences.dateFormat || 'DD/MM/YYYY',
            timeFormat: d.preferences.timeFormat || '12h',
            notifications: {
              criticalFindings: true, // Always locked on
              studyAssignments: d.preferences.notifications?.studyAssignments !== false,
              reportVerification: d.preferences.notifications?.reportVerification !== false,
              emailAlerts: d.preferences.notifications?.emailAlerts !== false,
              smsAlerts: Boolean(d.preferences.notifications?.smsAlerts),
              inAppAlerts: d.preferences.notifications?.inAppAlerts !== false,
            },
          });
        }
      }
    } catch (err) {
      console.error('Failed to load radiology staff profile:', err);
      if (effectiveUser) {
        setFirstName(effectiveUser.firstName || '');
        setLastName(effectiveUser.lastName || '');
        setPhone(effectiveUser.phone || '');
        setProfileImage(effectiveUser.profileImage || '');
      }
      setGlobalFeedback({
        type: 'error',
        message: 'Could not load complete profile from server. Displaying cached session details.',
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
      const res = await radiologyService.getProfileActivity();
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
      setGlobalFeedback({
        type: 'error',
        message: 'First name and last name are required.',
      });
      setProfileSaving(false);
      return;
    }

    try {
      const payload = {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
        alternatePhone: alternatePhone.trim(),
        dateOfBirth: dateOfBirth || null,
        gender,
        bloodGroup,
        address,
        emergencyContact,
        qualification: qualification.trim(),
        institution: institution.trim(),
        yearsOfExperience: Number(yearsOfExperience) || 0,
        licenseNumber: licenseNumber.trim(),
      };

      const res = await radiologyService.updateProfile(payload);
      if (res.data?.success) {
        setGlobalFeedback({
          type: 'success',
          message: 'Profile details saved successfully.',
        });
        if (updateUser) {
          updateUser({
            firstName: payload.firstName,
            lastName: payload.lastName,
            phone: payload.phone,
          });
        }
        await loadProfile();
        loadActivityLogs();
      }
    } catch (err) {
      console.error('Update profile error:', err);
      setGlobalFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to update personal information.',
      });
    } finally {
      setProfileSaving(false);
    }
  };

  // Handle Password Change
  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwdSaving(true);
    setPwdFeedback(null);

    if (!currentPassword) {
      setPwdFeedback({ type: 'error', message: 'Current password is required.' });
      setPwdSaving(false);
      return;
    }

    if (newPassword.length < 8) {
      setPwdFeedback({ type: 'error', message: 'New password must be at least 8 characters long.' });
      setPwdSaving(false);
      return;
    }

    if (newPassword !== confirmPassword) {
      setPwdFeedback({ type: 'error', message: 'New password and confirmation do not match.' });
      setPwdSaving(false);
      return;
    }

    if (currentPassword === newPassword) {
      setPwdFeedback({ type: 'error', message: 'New password must be different from current password.' });
      setPwdSaving(false);
      return;
    }

    try {
      const res = await radiologyService.changePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (res.data?.success) {
        setPwdFeedback({
          type: 'success',
          message: 'Password successfully changed. Your login credentials are now updated.',
        });
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        loadActivityLogs();
      }
    } catch (err) {
      console.error('Change password error:', err);
      setPwdFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to update password. Verify current password.',
      });
    } finally {
      setPwdSaving(false);
    }
  };

  // Handle Preferences Save
  const handleSavePreferences = async (e) => {
    e.preventDefault();
    setPrefSaving(true);
    setPrefFeedback(null);

    try {
      const res = await radiologyService.updatePreferences(preferences);
      if (res.data?.success) {
        setPrefFeedback({
          type: 'success',
          message: 'Preferences successfully saved.',
        });
        loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to update preferences:', err);
      setPrefFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to save preferences.',
      });
    } finally {
      setPrefSaving(false);
    }
  };

  // Handle Remote Sessions Revocation
  const handleRevokeSessions = async () => {
    setRevokingSessions(true);
    try {
      const res = await radiologyService.revokeOtherSessions();
      if (res.data?.success) {
        setShowRevokeModal(false);
        setGlobalFeedback({
          type: 'success',
          message: 'All other active sessions have been revoked successfully.',
        });
        await loadProfile();
        loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to revoke sessions:', err);
      setGlobalFeedback({
        type: 'error',
        message: err.response?.data?.message || 'Failed to revoke remote sessions.',
      });
    } finally {
      setRevokingSessions(false);
    }
  };

  // Handle Photo Selection
  const handlePhotoSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setGlobalFeedback({ type: 'error', message: 'Please select a valid image file (JPEG, PNG, WEBP).' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setGlobalFeedback({ type: 'error', message: 'Photo file size exceeds 5MB limit.' });
      return;
    }

    setPhotoFile(file);
    const reader = new FileReader();
    reader.onload = () => setPhotoPreview(reader.result);
    reader.readAsDataURL(file);
  };

  // Upload Photo
  const handleUploadPhoto = async () => {
    if (!photoFile) return;
    setPhotoUploading(true);
    try {
      const formData = new FormData();
      formData.append('photo', photoFile);

      const res = await radiologyService.uploadProfilePhoto(formData);
      if (res?.success || res?.data?.success) {
        const photoData = res?.data?.data || res?.data || {};
        const newImg = photoData?.profileImage;
        setProfileImage(newImg);
        if (updateUser) updateUser({ profileImage: newImg });
        setShowPhotoModal(false);
        setPhotoFile(null);
        setPhotoPreview(null);
        setGlobalFeedback({ type: 'success', message: 'Profile photo updated successfully.' });
        await loadProfile();
        loadActivityLogs();
      }
    } catch (err) {
      console.error('Photo upload failed:', err);
      setGlobalFeedback({ type: 'error', message: err.response?.data?.message || 'Photo upload failed.' });
    } finally {
      setPhotoUploading(false);
    }
  };

  // Remove Photo
  const handleDeletePhoto = async () => {
    setPhotoUploading(true);
    try {
      const res = await radiologyService.deleteProfilePhoto();
      if (res.data?.success) {
        setProfileImage('');
        if (updateUser) updateUser({ profileImage: '' });
        setShowPhotoModal(false);
        setPhotoFile(null);
        setPhotoPreview(null);
        setGlobalFeedback({ type: 'success', message: 'Profile photo removed. Default avatar restored.' });
        await loadProfile();
        loadActivityLogs();
      }
    } catch (err) {
      console.error('Failed to remove photo:', err);
      setGlobalFeedback({ type: 'error', message: err.response?.data?.message || 'Failed to remove photo.' });
    } finally {
      setPhotoUploading(false);
    }
  };

  // Filtered Activity Logs
  const filteredActivity = useMemo(() => {
    if (!activitySearch.trim()) return activityLogs;
    const q = activitySearch.toLowerCase();
    return activityLogs.filter(
      (log) =>
        log.title?.toLowerCase().includes(q) ||
        log.action?.toLowerCase().includes(q) ||
        log.ip?.toLowerCase().includes(q)
    );
  }, [activityLogs, activitySearch]);

  // Derived user initials
  const initials = useMemo(() => {
    const f = firstName || effectiveUser?.firstName || 'R';
    const l = lastName || effectiveUser?.lastName || 'S';
    return `${f.charAt(0)}${l.charAt(0)}`.toUpperCase();
  }, [firstName, lastName, effectiveUser]);

  const passwordStrength = useMemo(() => calculatePasswordStrength(newPassword), [newPassword]);
  const userAge = useMemo(() => calculateAge(dateOfBirth), [dateOfBirth]);

  if (initialLoading) {
    return (
      <div className="rad-profile-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '60vh' }}>
        <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem' }}>
          <RefreshCw size={36} className="animate-spin" style={{ color: 'var(--rad-prof-primary)' }} />
          <p style={{ color: 'var(--rad-prof-slate-600)', fontWeight: 600 }}>Loading radiology staff profile & credentials...</p>
        </div>
      </div>
    );
  }

  const hero = profileData || {
    personal: { fullName: `${effectiveUser?.firstName || ''} ${effectiveUser?.lastName || ''}`.trim() || 'Radiology Staff', email: effectiveUser?.email },
    professional: { employeeId: 'RAD-001', role: effectiveUser?.roleName || 'RADIOLOGY_STAFF', department: 'Radiology & Imaging', designation: 'Staff Specialist' },
    hospitalAssignment: { hospitalName: 'Central Care Diagnostic Center', hospitalBranch: 'MAIN-01', status: 'active' },
    completionScore: 85,
  };

  return (
    <div className="rad-profile-container">
      {/* ── Global Alert Feedback ── */}
      {globalFeedback && (
        <div className={`rad-alert rad-alert--${globalFeedback.type}`}>
          {globalFeedback.type === 'success' && <CheckCircle2 size={18} />}
          {globalFeedback.type === 'error' && <AlertCircle size={18} />}
          {globalFeedback.type === 'warning' && <AlertTriangle size={18} />}
          <span>{globalFeedback.message}</span>
          <button className="rad-alert-close" onClick={() => setGlobalFeedback(null)}>
            <X size={15} />
          </button>
        </div>
      )}

      {/* ── 1. Hero Profile Overview Card ── */}
      <div className="rad-profile-hero">
        <div className="rad-profile-hero__main">
          <div className="rad-profile-hero__identity">
            <div className="rad-profile-avatar-wrap">
              {profileImage ? (
                <img src={profileImage} alt="Profile" className="rad-profile-avatar" />
              ) : (
                <div className="rad-profile-avatar">{initials}</div>
              )}
              <button
                type="button"
                className="rad-profile-avatar-badge"
                title="Change Profile Photo"
                onClick={() => setShowPhotoModal(true)}
              >
                <Camera size={14} />
              </button>
            </div>

            <div className="rad-profile-title-area">
              <h2>
                {hero.personal?.fullName || `${firstName} ${lastName}`}
                <span title="Staff Verified" style={{ display: 'inline-flex', color: 'var(--rad-prof-primary)' }}>
                  <Shield size={18} />
                </span>
              </h2>

              <div className="rad-profile-meta-row">
                <span className="rad-profile-meta-item">
                  <Mail size={14} />
                  <span>{hero.personal?.email || effectiveUser?.email}</span>
                </span>
                {phone && (
                  <span className="rad-profile-meta-item">
                    <Phone size={14} />
                    <span>{phone}</span>
                  </span>
                )}
                <span className="rad-profile-meta-item">
                  <Building2 size={14} />
                  <span>{hero.hospitalAssignment?.hospitalName || 'Central Care Diagnostic Center'}</span>
                </span>
              </div>

              <div className="rad-profile-badges-row">
                <span className="rad-profile-badge rad-profile-badge--cyan">
                  <Briefcase size={12} />
                  <span>{hero.professional?.role || effectiveUser?.roleName || 'RADIOLOGY_STAFF'}</span>
                </span>
                <span className="rad-profile-badge rad-profile-badge--green">
                  <Check size={12} />
                  <span>{hero.hospitalAssignment?.status || 'Active Staff'}</span>
                </span>
                <span className="rad-profile-badge rad-profile-badge--slate">
                  <span>ID: {hero.professional?.employeeId}</span>
                </span>
                <span className="rad-profile-badge rad-profile-badge--amber">
                  <span>Branch: {hero.hospitalAssignment?.hospitalBranch || 'MAIN-01'}</span>
                </span>
              </div>
            </div>
          </div>

          {/* Profile Completion Card */}
          <div className="rad-profile-completion-card">
            <div className="rad-profile-completion-header">
              <span>Profile Completion</span>
              <span style={{ color: 'var(--rad-prof-primary)', fontWeight: 700 }}>
                {hero.completionScore || 85}%
              </span>
            </div>
            <div className="rad-profile-progress-bar-bg">
              <div
                className="rad-profile-progress-bar-fill"
                style={{ width: `${hero.completionScore || 85}%` }}
              />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--rad-prof-slate-500)' }}>
              <span>Verified Clinical Personnel</span>
              </div>
          </div>
        </div>
      </div>

      {/* ── 2. Navigation Tabs ── */}
      <div className="rad-profile-tabs">
        <button
          type="button"
          className={`rad-profile-tab-btn ${activeTab === 'overview' ? 'active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <User size={16} />
          <span>Personal Information</span>
        </button>

        <button
          type="button"
          className={`rad-profile-tab-btn ${activeTab === 'professional' ? 'active' : ''}`}
          onClick={() => setActiveTab('professional')}
        >
          <Award size={16} />
          <span>Professional & Hospital Affiliation</span>
        </button>

        <button
          type="button"
          className={`rad-profile-tab-btn ${activeTab === 'security' ? 'active' : ''}`}
          onClick={() => setActiveTab('security')}
        >
          <Lock size={16} />
          <span>Account Security & Password</span>
        </button>

        <button
          type="button"
          className={`rad-profile-tab-btn ${activeTab === 'preferences' ? 'active' : ''}`}
          onClick={() => setActiveTab('preferences')}
        >
          <Settings size={16} />
          <span>Preferences & Notifications</span>
        </button>

        <button
          type="button"
          className={`rad-profile-tab-btn ${activeTab === 'activity' ? 'active' : ''}`}
          onClick={() => setActiveTab('activity')}
        >
          <History size={16} />
          <span>Security & Activity Audit</span>
        </button>
      </div>

      {/* ── 3. Tab Content ── */}

      {/* TAB: Personal Information */}
      {activeTab === 'overview' && (
        <div className="rad-profile-card">
          <div className="rad-profile-card__header">
            <div className="rad-profile-card__title-group">
              <User size={20} style={{ color: 'var(--rad-prof-primary)' }} />
              <div>
                <h3 className="rad-profile-card__title">Personal Details & Contact Records</h3>
                <p className="rad-profile-card__subtitle">
                  Update your contact phone, residence address, and emergency point of contact.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleUpdatePersonalInfo}>
            <div className="rad-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* Names & Email */}
              <div className="rad-form-grid-3">
                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>First Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    className="rad-input"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Last Name *</span>
                  </label>
                  <input
                    type="text"
                    required
                    className="rad-input"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Account Email</span>
                    <small>Read-only</small>
                  </label>
                  <input
                    type="email"
                    disabled
                    className="rad-input"
                    value={effectiveUser?.email || ''}
                    title="Managed by Hospital IT Administration"
                  />
                </div>
              </div>

              {/* Phone, Gender, DOB */}
              <div className="rad-form-grid-3">
                <div className="rad-form-group">
                  <label className="rad-form-label">Primary Contact Phone</label>
                  <input
                    type="tel"
                    className="rad-input"
                    placeholder="+1 (555) 000-0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">Alternate Phone</label>
                  <input
                    type="tel"
                    className="rad-input"
                    placeholder="+1 (555) 111-2222"
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Date of Birth</span>
                    {userAge !== null && <small>{userAge} yrs old</small>}
                  </label>
                  <input
                    type="date"
                    className="rad-input"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </div>
              </div>

              {/* Gender & Blood Group */}
              <div className="rad-form-grid-2">
                <div className="rad-form-group">
                  <label className="rad-form-label">Gender Identity</label>
                  <select
                    className="rad-select"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">Blood Group</label>
                  <select
                    className="rad-select"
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

              {/* Residential Address */}
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0.5rem 0 1rem 0', color: 'var(--rad-prof-slate-800)' }}>
                  Residential Address
                </h4>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <div className="rad-form-group">
                    <label className="rad-form-label">Street Address</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="e.g. 742 Evergreen Terrace, Suite 100"
                      value={address.street || ''}
                      onChange={(e) => setAddress({ ...address, street: e.target.value })}
                    />
                  </div>

                  <div className="rad-form-grid-3">
                    <div className="rad-form-group">
                      <label className="rad-form-label">City</label>
                      <input
                        type="text"
                        className="rad-input"
                        placeholder="City"
                        value={address.city || ''}
                        onChange={(e) => setAddress({ ...address, city: e.target.value })}
                      />
                    </div>
                    <div className="rad-form-group">
                      <label className="rad-form-label">State / Province</label>
                      <input
                        type="text"
                        className="rad-input"
                        placeholder="State"
                        value={address.state || ''}
                        onChange={(e) => setAddress({ ...address, state: e.target.value })}
                      />
                    </div>
                    <div className="rad-form-group">
                      <label className="rad-form-label">Postal / ZIP Code</label>
                      <input
                        type="text"
                        className="rad-input"
                        placeholder="Postal Code"
                        value={address.postalCode || ''}
                        onChange={(e) => setAddress({ ...address, postalCode: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Emergency Contact */}
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0.5rem 0 1rem 0', color: 'var(--rad-prof-slate-800)' }}>
                  Emergency Contact Details
                </h4>
                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Contact Full Name</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="e.g. Jane Doe"
                      value={emergencyContact.name || ''}
                      onChange={(e) => setEmergencyContact({ ...emergencyContact, name: e.target.value })}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Relationship</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="e.g. Spouse, Parent, Sibling"
                      value={emergencyContact.relation || ''}
                      onChange={(e) => setEmergencyContact({ ...emergencyContact, relation: e.target.value })}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Emergency Phone</label>
                    <input
                      type="tel"
                      className="rad-input"
                      placeholder="+1 (555) 999-8888"
                      value={emergencyContact.phone || ''}
                      onChange={(e) => setEmergencyContact({ ...emergencyContact, phone: e.target.value })}
                    />
                  </div>
                </div>
              </div>

            </div>

            <div className="rad-profile-card__footer">
              <button
                type="submit"
                disabled={profileSaving}
                className="rad-btn rad-btn--primary"
              >
                <Save size={16} />
                <span>{profileSaving ? 'Saving Changes...' : 'Save Personal Details'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: Professional & Administrative Credentials */}
      {activeTab === 'professional' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Administrative Notice */}
          <div className="rad-alert rad-alert--info" style={{ margin: 0 }}>
            <Building2 size={18} />
            <div>
              <strong>Administrative Affiliation Notice:</strong> Department assignments, role hierarchy, hospital tenancy, and branch affiliations are managed under Hospital RBAC policies. Changes require administrative approval from the Hospital Administrator.
            </div>
          </div>

          <div className="rad-profile-card">
            <div className="rad-profile-card__header">
              <div className="rad-profile-card__title-group">
                <Briefcase size={20} style={{ color: 'var(--rad-prof-primary)' }} />
                <div>
                  <h3 className="rad-profile-card__title">Administrative Affiliation & Tenancy</h3>
                  <p className="rad-profile-card__subtitle">
                    Official hospital assignment, security role, and diagnostic imaging department privileges.
                  </p>
                </div>
              </div>
            </div>

            <div className="rad-profile-card__body">
              <div className="rad-form-grid-3">
                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Employee ID</span>
                    <small>Read-only</small>
                  </label>
                  <input
                    type="text"
                    disabled
                    className="rad-input"
                    value={hero.professional?.employeeId || 'RAD-001'}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Assigned Role</span>
                    <small>RBAC Guarded</small>
                  </label>
                  <input
                    type="text"
                    disabled
                    className="rad-input"
                    value={hero.professional?.role || effectiveUser?.roleName || 'RADIOLOGY_STAFF'}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Department</span>
                    <small>Read-only</small>
                  </label>
                  <input
                    type="text"
                    disabled
                    className="rad-input"
                    value={hero.professional?.department || 'Radiology & Imaging'}
                  />
                </div>
              </div>

              <div className="rad-form-grid-3" style={{ marginTop: '1.25rem' }}>
                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Hospital Organization</span>
                    <small>Multi-Tenant</small>
                  </label>
                  <input
                    type="text"
                    disabled
                    className="rad-input"
                    value={hero.hospitalAssignment?.hospitalName || 'Central Care Diagnostic Center'}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Assigned Branch</span>
                    <small>Branch Code</small>
                  </label>
                  <input
                    type="text"
                    disabled
                    className="rad-input"
                    value={hero.hospitalAssignment?.hospitalBranch || 'MAIN-01'}
                  />
                </div>

                <div className="rad-form-group">
                  <label className="rad-form-label">
                    <span>Employment Status</span>
                    <small>Active Record</small>
                  </label>
                  <input
                    type="text"
                    disabled
                    className="rad-input"
                    value={hero.professional?.employmentStatus || 'Active Staff Member'}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Clinical Credentials & Specialization */}
          <div className="rad-profile-card">
            <div className="rad-profile-card__header">
              <div className="rad-profile-card__title-group">
                <Award size={20} style={{ color: 'var(--rad-prof-primary)' }} />
                <div>
                  <h3 className="rad-profile-card__title">Clinical Qualifications & Licensing</h3>
                  <p className="rad-profile-card__subtitle">
                    Diagnostic imaging credentials, board registrations, and academic degrees.
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleUpdatePersonalInfo}>
              <div className="rad-profile-card__body">
                <div className="rad-form-grid-2">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Academic Qualifications</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="e.g. B.Sc Medical Imaging Technology, DMRD, MD Radiology"
                      value={qualification}
                      onChange={(e) => setQualification(e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Degree / Conferring Institution</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="e.g. National Board of Medical Examinations"
                      value={institution}
                      onChange={(e) => setInstitution(e.target.value)}
                    />
                  </div>
                </div>

                <div className="rad-form-grid-2" style={{ marginTop: '1.25rem' }}>
                  <div className="rad-form-group">
                    <label className="rad-form-label">Medical Board Registration / License Number</label>
                    <input
                      type="text"
                      className="rad-input"
                      placeholder="e.g. RAD-LIC-98432-MD"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                    />
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Years of Clinical Experience</label>
                    <input
                      type="number"
                      min="0"
                      max="60"
                      className="rad-input"
                      value={yearsOfExperience}
                      onChange={(e) => setYearsOfExperience(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="rad-profile-card__footer">
                <button
                  type="submit"
                  disabled={profileSaving}
                  className="rad-btn rad-btn--primary"
                >
                  <Save size={16} />
                  <span>{profileSaving ? 'Saving Credentials...' : 'Save Credentials'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB: Account Security & Password */}
      {activeTab === 'security' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          {/* Feedback */}
          {pwdFeedback && (
            <div className={`rad-alert rad-alert--${pwdFeedback.type}`}>
              {pwdFeedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <span>{pwdFeedback.message}</span>
              <button className="rad-alert-close" onClick={() => setPwdFeedback(null)}>
                <X size={15} />
              </button>
            </div>
          )}

          {/* Change Password Card */}
          <div className="rad-profile-card">
            <div className="rad-profile-card__header">
              <div className="rad-profile-card__title-group">
                <Lock size={20} style={{ color: 'var(--rad-prof-primary)' }} />
                <div>
                  <h3 className="rad-profile-card__title">Authentication & Password Security</h3>
                  <p className="rad-profile-card__subtitle">
                    Enforce clinical-grade HIPAA authentication security standards. Minimum 8 characters required.
                  </p>
                </div>
              </div>
            </div>

            <form onSubmit={handleChangePassword}>
              <div className="rad-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                <div className="rad-form-group">
                  <label className="rad-form-label">Current Account Password *</label>
                  <div className="rad-input-with-icon">
                    <input
                      type={showCurrentPwd ? 'text' : 'password'}
                      required
                      className="rad-input"
                      placeholder="Enter your current password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                    />
                    <button
                      type="button"
                      className="rad-input-icon-btn"
                      onClick={() => setShowCurrentPwd(!showCurrentPwd)}
                    >
                      {showCurrentPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="rad-form-grid-2">
                  <div className="rad-form-group">
                    <label className="rad-form-label">New Password *</label>
                    <div className="rad-input-with-icon">
                      <input
                        type={showNewPwd ? 'text' : 'password'}
                        required
                        className="rad-input"
                        placeholder="At least 8 characters"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="rad-input-icon-btn"
                        onClick={() => setShowNewPwd(!showNewPwd)}
                      >
                        {showNewPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {/* Password Strength Meter */}
                    {newPassword && (
                      <div className="rad-password-strength-wrap">
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', fontWeight: 600 }}>
                          <span>Password Strength</span>
                          <span style={{ color: passwordStrength.score >= 4 ? 'var(--rad-prof-success)' : 'var(--rad-prof-warning)' }}>
                            {passwordStrength.label}
                          </span>
                        </div>
                        <div className="rad-password-meter">
                          {[1, 2, 3, 4, 5].map((level) => (
                            <div
                              key={level}
                              className={`rad-password-meter-segment ${passwordStrength.score >= level ? passwordStrength.class : ''}`}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Confirm New Password *</label>
                    <div className="rad-input-with-icon">
                      <input
                        type={showConfirmPwd ? 'text' : 'password'}
                        required
                        className="rad-input"
                        placeholder="Re-enter new password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                      />
                      <button
                        type="button"
                        className="rad-input-icon-btn"
                        onClick={() => setShowConfirmPwd(!showConfirmPwd)}
                      >
                        {showConfirmPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Password Criteria Checklist */}
                <div className="rad-password-checks">
                  <span className={`rad-password-check-item ${newPassword.length >= 8 ? 'met' : ''}`}>
                    {newPassword.length >= 8 ? <Check size={13} /> : <X size={13} />}
                    <span>Minimum 8 characters</span>
                  </span>
                  <span className={`rad-password-check-item ${/[A-Z]/.test(newPassword) ? 'met' : ''}`}>
                    {/[A-Z]/.test(newPassword) ? <Check size={13} /> : <X size={13} />}
                    <span>At least one uppercase letter (A-Z)</span>
                  </span>
                  <span className={`rad-password-check-item ${/[0-9]/.test(newPassword) ? 'met' : ''}`}>
                    {/[0-9]/.test(newPassword) ? <Check size={13} /> : <X size={13} />}
                    <span>At least one numeric digit (0-9)</span>
                  </span>
                  <span className={`rad-password-check-item ${/[!@#$%^&*(),.?":{}|<>]/.test(newPassword) ? 'met' : ''}`}>
                    {/[!@#$%^&*(),.?":{}|<>]/.test(newPassword) ? <Check size={13} /> : <X size={13} />}
                    <span>At least one special character (!@#$)</span>
                  </span>
                </div>
              </div>

              <div className="rad-profile-card__footer">
                <button
                  type="submit"
                  disabled={pwdSaving || !newPassword || !currentPassword}
                  className="rad-btn rad-btn--primary"
                >
                  <Lock size={15} />
                  <span>{pwdSaving ? 'Updating Password...' : 'Update Password'}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Active Sessions & Security Inspection */}
          <div className="rad-profile-card">
            <div className="rad-profile-card__header">
              <div className="rad-profile-card__title-group">
                <Laptop size={20} style={{ color: 'var(--rad-prof-primary)' }} />
                <div>
                  <h3 className="rad-profile-card__title">Active Clinical Sessions</h3>
                  <p className="rad-profile-card__subtitle">
                    Current workstation login and active remote session tokens.
                  </p>
                </div>
              </div>
            </div>

            <div className="rad-profile-card__body">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', background: '#fafbfc', border: '1px solid var(--rad-prof-slate-200)', borderRadius: 'var(--rad-prof-radius-md)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'var(--rad-prof-primary-light)', color: 'var(--rad-prof-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Laptop size={22} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '0.95rem' }}>
                        {profileData?.session?.currentDevice || 'Current Browser Session'}
                      </strong>
                      <span className="rad-profile-badge rad-profile-badge--green">This Workstation</span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: 'var(--rad-prof-slate-500)', marginTop: '0.2rem' }}>
                      IP Address: {profileData?.session?.currentIp || '127.0.0.1'} • Logged in: {formatDateTime(profileData?.session?.loginTime || new Date())}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="rad-btn rad-btn--danger"
                  onClick={() => setShowRevokeModal(true)}
                >
                  <span>Revoke Other Sessions</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB: Preferences & Notifications */}
      {activeTab === 'preferences' && (
        <div className="rad-profile-card">
          <div className="rad-profile-card__header">
            <div className="rad-profile-card__title-group">
              <Settings size={20} style={{ color: 'var(--rad-prof-primary)' }} />
              <div>
                <h3 className="rad-profile-card__title">System & Notification Preferences</h3>
                <p className="rad-profile-card__subtitle">
                  Configure clinical notifications, emergency critical finding alerts, and localization format.
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSavePreferences}>
            <div className="rad-profile-card__body" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              
              {/* Feedback */}
              {prefFeedback && (
                <div className={`rad-alert rad-alert--${prefFeedback.type}`}>
                  {prefFeedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                  <span>{prefFeedback.message}</span>
                  <button className="rad-alert-close" onClick={() => setPrefFeedback(null)}>
                    <X size={15} />
                  </button>
                </div>
              )}

              {/* Localization Formats */}
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 1rem 0', color: 'var(--rad-prof-slate-800)' }}>
                  Workstation Display & Formats
                </h4>
                <div className="rad-form-grid-3">
                  <div className="rad-form-group">
                    <label className="rad-form-label">Display Theme</label>
                    <select
                      className="rad-select"
                      value={preferences.theme}
                      onChange={(e) => setPreferences({ ...preferences, theme: e.target.value })}
                    >
                      <option value="system">System Default</option>
                      <option value="light">Clinical Light</option>
                      <option value="dark">Diagnostic Dark</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Date Format</label>
                    <select
                      className="rad-select"
                      value={preferences.dateFormat}
                      onChange={(e) => setPreferences({ ...preferences, dateFormat: e.target.value })}
                    >
                      <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 25/12/2026)</option>
                      <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 12/25/2026)</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD (ISO 8601)</option>
                    </select>
                  </div>

                  <div className="rad-form-group">
                    <label className="rad-form-label">Time Format</label>
                    <select
                      className="rad-select"
                      value={preferences.timeFormat}
                      onChange={(e) => setPreferences({ ...preferences, timeFormat: e.target.value })}
                    >
                      <option value="12h">12-Hour (AM / PM)</option>
                      <option value="24h">24-Hour (Military / Hospital Standard)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Notification Channels */}
              <div>
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0.5rem 0 1rem 0', color: 'var(--rad-prof-slate-800)' }}>
                  Clinical Alerts & Notification Channels
                </h4>

                {/* Critical Findings Alert - Mandatory */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <span className="rad-toggle-title">Critical & Urgent Diagnostic Findings</span>
                      <span className="rad-profile-badge rad-profile-badge--amber" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Lock size={10} />
                        <span>Mandatory Clinical Policy</span>
                      </span>
                    </div>
                    <span className="rad-toggle-desc">
                      Critical abnormalities and stat radiological findings must always alert the assigned team. Cannot be disabled.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input type="checkbox" checked disabled />
                    <span className="rad-slider" style={{ opacity: 0.85, cursor: 'not-allowed' }} />
                  </label>
                </div>

                {/* Study Assignment Notifications */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Imaging Study Assignments</span>
                    <span className="rad-toggle-desc">
                      Notify immediately when an imaging examination is assigned to your queue.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.studyAssignments}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, studyAssignments: e.target.checked },
                        })
                      }
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                {/* Report Verification Alerts */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Report Verification & Re-Read Requests</span>
                    <span className="rad-toggle-desc">
                      Receive alerts when radiology reports are ready for consultant radiologist review or sign-off.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.reportVerification}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, reportVerification: e.target.checked },
                        })
                      }
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                {/* In-App Alerts */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">In-App Live Toast Banners</span>
                    <span className="rad-toggle-desc">
                      Display instantaneous popup toasts for appointment check-ins and queue updates.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.inAppAlerts}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, inAppAlerts: e.target.checked },
                        })
                      }
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                {/* Email Notifications */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">Email Notification Digest</span>
                    <span className="rad-toggle-desc">
                      Receive shift summaries and urgent case dispatches at {effectiveUser?.email}.
                    </span>
                  </div>
                  <label className="rad-switch">
                    <input
                      type="checkbox"
                      checked={preferences.notifications.emailAlerts}
                      onChange={(e) =>
                        setPreferences({
                          ...preferences,
                          notifications: { ...preferences.notifications, emailAlerts: e.target.checked },
                        })
                      }
                    />
                    <span className="rad-slider" />
                  </label>
                </div>

                {/* SMS Alerts */}
                <div className="rad-toggle-row">
                  <div className="rad-toggle-info">
                    <span className="rad-toggle-title">SMS Urgent Mobile Alerts</span>
                    <span className="rad-toggle-desc">
                      Receive critical alerts via SMS on verified mobile number {phone || '(Not configured)'}.
                    </span>
                  </div>
                  <label className="rad-switch">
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
                    <span className="rad-slider" />
                  </label>
                </div>

              </div>

            </div>

            <div className="rad-profile-card__footer">
              <button
                type="submit"
                disabled={prefSaving}
                className="rad-btn rad-btn--primary"
              >
                <Save size={16} />
                <span>{prefSaving ? 'Saving Preferences...' : 'Save Preferences'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB: Security & Activity Audit */}
      {activeTab === 'activity' && (
        <div className="rad-profile-card">
          <div className="rad-profile-card__header">
            <div className="rad-profile-card__title-group">
              <History size={20} style={{ color: 'var(--rad-prof-primary)' }} />
              <div>
                <h3 className="rad-profile-card__title">Security & Account Audit Trail</h3>
                <p className="rad-profile-card__subtitle">
                  Immutable audit records of logins, profile modifications, and credential updates.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <input
                type="text"
                placeholder="Search audit events..."
                className="rad-input"
                style={{ width: 220, padding: '0.45rem 0.75rem', fontSize: '0.8rem' }}
                value={activitySearch}
                onChange={(e) => setActivitySearch(e.target.value)}
              />
              </div>
          </div>

          <div className="rad-profile-card__body">
            {filteredActivity.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '3rem 1rem', color: 'var(--rad-prof-slate-500)' }}>
                <History size={40} style={{ opacity: 0.35, marginBottom: '0.5rem' }} />
                <p style={{ fontWeight: 600 }}>No matching audit activity found</p>
                <small>Audit trail events are created upon security updates, logins, and profile changes.</small>
              </div>
            ) : (
              <div className="rad-audit-timeline">
                {filteredActivity.map((log) => (
                  <div key={log.id} className="rad-audit-item">
                    <div className="rad-audit-item-header">
                      <span className="rad-audit-action-title">
                        {log.title || log.action}
                      </span>
                      <span className="rad-audit-timestamp">
                        {formatDateTime(log.timestamp)}
                      </span>
                    </div>

                    <div className="rad-audit-meta">
                      <span>Source IP: {log.ip || '127.0.0.1'}</span>
                      {log.details?.updatedFields && (
                        <span> • Fields: {log.details.updatedFields.join(', ')}</span>
                      )}
                      {log.details?.filename && (
                        <span> • File: {log.details.filename}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── Photo Management Modal ── */}
      {showPhotoModal && (
        <div className="rad-modal-overlay" onClick={() => setShowPhotoModal(false)}>
          <div className="rad-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="rad-modal-header">
              <h3 className="rad-modal-title">Manage Staff Profile Photo</h3>
              <button
                type="button"
                className="rad-alert-close"
                onClick={() => setShowPhotoModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="rad-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', alignItems: 'center' }}>
              <div style={{ width: 120, height: 120, borderRadius: '50%', overflow: 'hidden', border: '3px solid var(--rad-prof-primary-border)', position: 'relative' }}>
                {photoPreview || profileImage ? (
                  <img
                    src={photoPreview || profileImage}
                    alt="Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />
                ) : (
                  <div className="rad-profile-avatar" style={{ width: '100%', height: '100%', fontSize: '2.5rem' }}>
                    {initials}
                  </div>
                )}
              </div>

              <div style={{ textAlign: 'center' }}>
                <p style={{ margin: '0 0 0.25rem 0', fontWeight: 600, fontSize: '0.9rem' }}>
                  Select a clinical portrait (JPEG, PNG, WEBP)
                </p>
                <small style={{ color: 'var(--rad-prof-slate-500)' }}>Maximum file size: 5 MB</small>
              </div>

              <input
                type="file"
                id="photoFileInput"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handlePhotoSelect}
              />

              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="rad-btn rad-btn--secondary"
                  onClick={() => document.getElementById('photoFileInput').click()}
                >
                  <Upload size={15} />
                  <span>Choose Photo File</span>
                </button>

                {profileImage && (
                  <button
                    type="button"
                    className="rad-btn rad-btn--danger"
                    disabled={photoUploading}
                    onClick={handleDeletePhoto}
                  >
                    <Trash2 size={15} />
                    <span>Remove Photo</span>
                  </button>
                )}
              </div>
            </div>

            <div className="rad-modal-footer">
              <button
                type="button"
                className="rad-btn rad-btn--secondary"
                onClick={() => setShowPhotoModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!photoFile || photoUploading}
                className="rad-btn rad-btn--primary"
                onClick={handleUploadPhoto}
              >
                <Check size={16} />
                <span>{photoUploading ? 'Uploading...' : 'Save Photo'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Remote Session Revocation Modal ── */}
      {showRevokeModal && (
        <div className="rad-modal-overlay" onClick={() => setShowRevokeModal(false)}>
          <div className="rad-modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="rad-modal-header">
              <h3 className="rad-modal-title">Revoke Other Active Sessions</h3>
              <button
                type="button"
                className="rad-alert-close"
                onClick={() => setShowRevokeModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="rad-modal-body">
              <div className="rad-alert rad-alert--warning" style={{ margin: '0 0 1rem 0' }}>
                <AlertTriangle size={18} />
                <span>
                  This action will invalidate all other logged-in browser tokens and mobile sessions for your account. You will remain logged in on this current workstation only.
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--rad-prof-slate-700)' }}>
                Are you sure you wish to terminate all remote sessions across all devices?
              </p>
            </div>

            <div className="rad-modal-footer">
              <button
                type="button"
                className="rad-btn rad-btn--secondary"
                onClick={() => setShowRevokeModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={revokingSessions}
                className="rad-btn rad-btn--danger"
                onClick={handleRevokeSessions}
              >
                <Shield size={16} />
                <span>{revokingSessions ? 'Revoking Sessions...' : 'Confirm Revoke All'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
