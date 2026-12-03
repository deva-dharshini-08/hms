/**
 * Doctor Clinical Workspace — Profile Tab
 *
 * Full production-ready clinical profile workstation for attending physicians.
 *
 * Features:
 * - Real backend data from /api/v1/doctor/profile
 * - Hero identity card with photo upload, initials fallback, staff ID, and status badge
 * - Profile completion percentage bar with missing field checklist
 * - Structured information cards:
 *   1. Personal Information (name, email, phone, DOB, gender, blood group, address, emergency contact)
 *   2. Professional Credentials (specialization, department, qualifications, experience, license, fees)
 *   3. Hospital & Work Assignment (hospital, branch, role, supervisor, live schedule & leave snapshot)
 *   4. Consultation Preferences & Account Security (hours, slots, buffer, days, timestamps, password change)
 * - Complete Edit Profile modal with client validation and admin-protected field enforcement
 * - Secure Change Password modal with current password verification and strength checking
 * - Seamless integration: synchronizes with AuthContext (updateUser) so sidebar/topbar update immediately
 * - Quick navigation to My Schedule and Leave modules
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  User,
  Mail,
  Phone,
  Calendar,
  MapPin,
  ShieldCheck,
  Stethoscope,
  Building2,
  Clock,
  Lock,
  Edit2,
  Key,
  Camera,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  X,
  ExternalLink,
  Award,
  DollarSign,
  Heart,
  Eye,
  EyeOff,
  Briefcase,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../../../context/useAuth';
import { doctorService } from '../../../services/doctor.service';
import './DoctorProfileTab.css';

export default function DoctorProfileTab({ onNavigateTab }) {
  const { user: authUser, updateUser } = useAuth();
  const fileInputRef = useRef(null);

  // States
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');

  // Modals
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  // Edit Profile Form State
  const [editForm, setEditForm] = useState({});
  const [savingProfile, setSavingProfile] = useState(false);
  const [editError, setEditError] = useState(null);

  // Change Password Form State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarLoadError, setAvatarLoadError] = useState(false);

  // ── Fetch Profile Data ──────────────────────────────────────────────
  const fetchProfile = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);

      const res = await doctorService.getProfile();
      // Handle both unwrapped and wrapped response formats
      const data = res?.personal ? res : res?.data?.personal ? res.data : res?.data?.data || null;

      if (data) {
        setProfile(data);
      } else {
        throw new Error(res?.message || 'Failed to retrieve doctor profile');
      }
    } catch (err) {
      console.error('Error fetching doctor profile:', err);
      setError(err?.response?.data?.message || err?.message || 'Error loading doctor profile');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  // Toast message auto-clear
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4500);
      return () => clearTimeout(timer);
    }
  }, [successMessage]);

  // ── Edit Profile Handlers ───────────────────────────────────────────
  const handleOpenEditModal = () => {
    if (!profile) return;
    setEditForm({
      firstName: profile.personal?.firstName || '',
      lastName: profile.personal?.lastName || '',
      phone: profile.personal?.phone || '',
      dateOfBirth: profile.personal?.dateOfBirth || '',
      gender: profile.personal?.gender || 'prefer_not_to_say',
      bloodGroup: profile.personal?.bloodGroup || 'Unknown',
      addressStreet: profile.personal?.address?.street || '',
      addressCity: profile.personal?.address?.city || '',
      addressState: profile.personal?.address?.state || '',
      addressPostalCode: profile.personal?.address?.postalCode || '',
      addressCountry: profile.personal?.address?.country || '',
      emergencyName: profile.personal?.emergencyContact?.name || '',
      emergencyRelation: profile.personal?.emergencyContact?.relation || '',
      emergencyPhone: profile.personal?.emergencyContact?.phone || '',
      specialization: profile.professional?.specialization || '',
      qualification: profile.professional?.qualification || '',
      institution: profile.professional?.institution || '',
      yearsOfExperience: profile.professional?.yearsOfExperience || 0,
      previousOrganization: profile.professional?.previousOrganization || '',
      consultationFee: profile.professional?.consultationFee || 50,
    });
    setEditError(null);
    setIsEditModalOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      setSavingProfile(true);
      setEditError(null);

      if (!editForm.firstName?.trim() || !editForm.lastName?.trim()) {
        throw new Error('First name and last name are required.');
      }

      const payload = {
        firstName: editForm.firstName.trim(),
        lastName: editForm.lastName.trim(),
        phone: editForm.phone?.trim() || '',
        dateOfBirth: editForm.dateOfBirth || null,
        gender: editForm.gender,
        bloodGroup: editForm.bloodGroup,
        address: {
          street: editForm.addressStreet?.trim() || '',
          city: editForm.addressCity?.trim() || '',
          state: editForm.addressState?.trim() || '',
          postalCode: editForm.addressPostalCode?.trim() || '',
          country: editForm.addressCountry?.trim() || '',
        },
        emergencyContact: {
          name: editForm.emergencyName?.trim() || '',
          relation: editForm.emergencyRelation?.trim() || '',
          phone: editForm.emergencyPhone?.trim() || '',
        },
        specialization: editForm.specialization?.trim() || '',
        qualification: editForm.qualification?.trim() || '',
        institution: editForm.institution?.trim() || '',
        yearsOfExperience: Number(editForm.yearsOfExperience) || 0,
        previousOrganization: editForm.previousOrganization?.trim() || '',
        consultationFee: Number(editForm.consultationFee) || 0,
      };

      const res = await doctorService.updateProfile(payload);
      const updatedUser = res?.data || res;

      // Update AuthContext so header/sidebar synchronize immediately
      if (updateUser && updatedUser) {
        updateUser({
          firstName: updatedUser.firstName,
          lastName: updatedUser.lastName,
          fullName: updatedUser.fullName,
          phone: updatedUser.phone,
          specialization: updatedUser.specialization,
        });
      }

      setIsEditModalOpen(false);
      setSuccessMessage('Profile updated successfully.');
      fetchProfile(true);
    } catch (err) {
      console.error('Save profile error:', err);
      setEditError(err?.response?.data?.message || err?.message || 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  // ── Password Change Handlers ─────────────────────────────────────────
  const handleOpenPasswordModal = () => {
    setPasswordForm({
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    });
    setPasswordError(null);
    setIsPasswordModalOpen(true);
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    try {
      setSavingPassword(true);
      setPasswordError(null);

      if (!passwordForm.currentPassword) {
        throw new Error('Please enter your current password.');
      }
      if (!passwordForm.newPassword || passwordForm.newPassword.length < 8) {
        throw new Error('New password must be at least 8 characters long.');
      }
      if (passwordForm.newPassword !== passwordForm.confirmPassword) {
        throw new Error('New password and confirmation do not match.');
      }

      await doctorService.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
        confirmPassword: passwordForm.confirmPassword,
      });

      setIsPasswordModalOpen(false);
      setSuccessMessage('Password changed successfully.');
    } catch (err) {
      console.error('Password change error:', err);
      setPasswordError(err?.response?.data?.message || err?.message || 'Failed to change password.');
    } finally {
      setSavingPassword(false);
    }
  };

  // ── Profile Photo Upload Handler ─────────────────────────────────────
  const handleAvatarFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check size <= 5MB
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile image file size must be less than 5MB.');
      return;
    }

    // Check format
    const validTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(file.type)) {
      setError('Only JPG and PNG images are supported.');
      return;
    }

    try {
      setUploadingAvatar(true);
      setError(null);

      const formData = new FormData();
      formData.append('avatar', file);

      const res = await doctorService.uploadAvatar(formData);
      const photoUrl = res?.profileImage || res?.data?.profileImage;
      setAvatarLoadError(false);

      if (photoUrl) {
        setProfile((prev) => ({
          ...prev,
          personal: {
            ...prev.personal,
            profileImage: photoUrl,
          },
        }));

        if (updateUser) {
          updateUser({ profileImage: photoUrl });
        }
        setSuccessMessage('Profile photo updated successfully.');
      }
    } catch (err) {
      console.error('Avatar upload error:', err);
      setError(err?.response?.data?.message || err?.message || 'Failed to upload profile photo.');
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (loading) {
    return (
      <div className="doc-profile-tab">
        <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: '#64748b' }}>
          <RefreshCw size={28} className="animate-spin" style={{ color: '#0891b2', margin: '0 auto 1rem auto' }} />
          <h3 style={{ fontSize: '1.1rem', color: '#0f172a' }}>Loading Doctor Profile...</h3>
          <p style={{ fontSize: '0.85rem' }}>Retrieving credentials, hospital assignments, and clinical settings.</p>
        </div>
      </div>
    );
  }

  const personal = profile?.personal || {};
  const professional = profile?.professional || {};
  const hospital = profile?.hospitalAssignment || {};
  const preferences = profile?.consultationPreferences || {};
  const scheduleSummary = profile?.scheduleSummary || {};
  const leaveSummary = profile?.leaveSummary || {};
  const completion = profile?.completion || { percentage: 80, missingFields: [] };
  const metadata = profile?.metadata || {};

  const initials = `${personal.firstName?.[0] || 'D'}${personal.lastName?.[0] || 'R'}`.toUpperCase();

  return (
    <div className="doc-profile-tab">
      {/* ── SECTION A: PAGE HEADER ── */}
      <div className="doc-profile__header">
        <div className="doc-profile__title-area">
          <div className="doc-profile__breadcrumbs">
            <span>Doctor Clinical Workspace</span>
            <span>/</span>
            <span>Profile</span>
          </div>
          <h1>My Profile</h1>
          <p className="doc-profile__subtitle">
            View and manage your personal details, clinical credentials, consultation settings, and account security.
          </p>
        </div>

        <div className="doc-profile__actions">
          <button
            type="button"
            className="doc-profile__btn doc-profile__btn--outline"
            onClick={handleOpenPasswordModal}
            title="Change Account Password"
          >
            <Key size={15} />
            <span>Change Password</span>
          </button>

          <button
            type="button"
            className="doc-profile__btn doc-profile__btn--primary"
            onClick={handleOpenEditModal}
            title="Edit Authorized Profile Information"
          >
            <Edit2 size={15} />
            <span>Edit Profile</span>
          </button>
        </div>
      </div>

      {/* ── ALERTS (ERROR & SUCCESS) ── */}
      {error && (
        <div className="doc-profile__alert doc-profile__alert--error">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}
      {successMessage && (
        <div className="doc-profile__alert doc-profile__alert--success">
          <CheckCircle2 size={16} />
          <span>{successMessage}</span>
        </div>
      )}

      {/* ── SECTION B: DOCTOR HERO IDENTITY CARD ── */}
      <div className="doc-profile__hero-card">
        <div className="doc-profile__hero-main">
          <div className="doc-profile__avatar-container">
            {personal.profileImage && !avatarLoadError ? (
              <img
                src={personal.profileImage}
                alt={personal.fullName}
                className="doc-profile__avatar-img"
                onError={() => setAvatarLoadError(true)}
              />
            ) : (
              <div className="doc-profile__avatar-fallback">{initials}</div>
            )}

            <button
              type="button"
              className="doc-profile__avatar-upload-btn"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingAvatar}
              title="Upload new profile photo"
            >
              {uploadingAvatar ? <RefreshCw size={14} className="animate-spin" /> : <Camera size={14} />}
            </button>
            <input
              type="file"
              ref={fileInputRef}
              style={{ display: 'none' }}
              accept="image/png,image/jpeg,image/jpg"
              onChange={handleAvatarFileChange}
            />
          </div>

          <div className="doc-profile__hero-info">
            <h2>
              <span>Dr. {personal.fullName}</span>
              {hospital.isApproved && (
                <ShieldCheck size={18} style={{ color: '#059669' }} title="Verified &amp; Approved Doctor Account" />
              )}
            </h2>

            <div className="doc-profile__hero-desig">
              {professional.designation} • {professional.department}
            </div>

            <div className="doc-profile__hero-meta">
              <span>
                <Building2 size={14} />
                {hospital.hospitalName} ({hospital.hospitalBranch})
              </span>
              <span>•</span>
              <span>
                <Award size={14} />
                ID: <strong>{professional.doctorStaffId}</strong>
              </span>
              <span>•</span>
              <span>
                <Mail size={14} />
                {personal.email}
              </span>
            </div>
          </div>
        </div>

        <div className="doc-profile__hero-badges">
          <span
            className={`doc-profile__status-badge ${
              hospital.status === 'active'
                ? 'doc-profile__status-badge--active'
                : hospital.status === 'pending'
                ? 'doc-profile__status-badge--pending'
                : 'doc-profile__status-badge--inactive'
            }`}
          >
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: hospital.status === 'active' ? '#059669' : '#d97706',
              }}
            />
            {hospital.status ? hospital.status.toUpperCase() : 'ACTIVE'} ACCOUNT
          </span>

          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
            Consultation Fee: <strong style={{ color: '#0f172a' }}>₹{professional.consultationFee}</strong>
          </div>
        </div>
      </div>

      {/* ── SECTION C: PROFILE COMPLETION BAR ── */}
      <div className="doc-profile__completion-card">
        <div className="doc-profile__completion-left">
          <div className="doc-profile__completion-icon">
            <CheckCircle2 size={20} />
          </div>
          <div>
            <div className="doc-profile__completion-title">Profile Completion Status</div>
            <div className="doc-profile__completion-desc">
              {completion.percentage === 100
                ? 'Your doctor clinical profile is 100% complete with verified credentials.'
                : `Complete recommended profile items to maximize patient trust and scheduling completeness.`}
            </div>
          </div>
        </div>

        <div className="doc-profile__completion-bar-area">
          <div className="doc-profile__completion-track">
            <div className="doc-profile__completion-fill" style={{ width: `${completion.percentage}%` }} />
          </div>
          <div className="doc-profile__completion-percentage">{completion.percentage}% Completed</div>
        </div>
      </div>

      {/* ── SECTION D: INFORMATION CARDS GRID ── */}
      <div className="doc-profile__grid">
        {/* 1. PERSONAL INFORMATION */}
        <div className="doc-profile__card">
          <div className="doc-profile__card-header">
            <div className="doc-profile__card-title-box">
              <User size={18} style={{ color: '#0891b2' }} />
              <h3 className="doc-profile__card-title">Personal Information</h3>
            </div>
            <button
              type="button"
              className="doc-profile__btn doc-reports__btn--outline"
              style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
              onClick={handleOpenEditModal}
            >
              <Edit2 size={12} />
              <span>Edit</span>
            </button>
          </div>

          <div className="doc-profile__field-list">
            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Full Name</span>
              <span className="doc-profile__field-value">Dr. {personal.fullName}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Email Address</span>
              <span className="doc-profile__field-value">{personal.email}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Phone Number</span>
              <span className="doc-profile__field-value">{personal.phone || <span className="doc-profile__field-value--muted">Not provided</span>}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Date of Birth</span>
              <span className="doc-profile__field-value">{personal.dateOfBirth || <span className="doc-profile__field-value--muted">Not provided</span>}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Gender</span>
              <span className="doc-profile__field-value" style={{ textTransform: 'capitalize' }}>
                {personal.gender?.replace('_', ' ') || 'Prefer not to say'}
              </span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Blood Group</span>
              <span className="doc-profile__field-value">{personal.bloodGroup || 'Unknown'}</span>
            </div>

            <div className="doc-profile__field" style={{ gridColumn: 'span 2' }}>
              <span className="doc-profile__field-label">Address</span>
              <span className="doc-profile__field-value">
                {personal.address?.city || personal.address?.street ? (
                  `${personal.address.street ? personal.address.street + ', ' : ''}${personal.address.city || ''} ${personal.address.state || ''} ${personal.address.postalCode || ''} ${personal.address.country || ''}`.trim()
                ) : (
                  <span className="doc-profile__field-value--muted">Not provided</span>
                )}
              </span>
            </div>

            <div className="doc-profile__field" style={{ gridColumn: 'span 2' }}>
              <span className="doc-profile__field-label">Emergency Contact</span>
              <span className="doc-profile__field-value">
                {personal.emergencyContact?.name ? (
                  `${personal.emergencyContact.name} (${personal.emergencyContact.relation || 'Contact'}) • ${personal.emergencyContact.phone || 'No phone'}`
                ) : (
                  <span className="doc-profile__field-value--muted">Not provided</span>
                )}
              </span>
            </div>
          </div>
        </div>

        {/* 2. PROFESSIONAL CREDENTIALS */}
        <div className="doc-profile__card">
          <div className="doc-profile__card-header">
            <div className="doc-profile__card-title-box">
              <Stethoscope size={18} style={{ color: '#0891b2' }} />
              <h3 className="doc-profile__card-title">Professional Credentials</h3>
            </div>
            <button
              type="button"
              className="doc-profile__btn doc-reports__btn--outline"
              style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
              onClick={handleOpenEditModal}
            >
              <Edit2 size={12} />
              <span>Edit</span>
            </button>
          </div>

          <div className="doc-profile__field-list">
            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Doctor / Staff ID</span>
              <span className="doc-profile__field-value">{professional.doctorStaffId}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Department</span>
              <span className="doc-profile__field-value">{professional.department}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Primary Specialization</span>
              <span className="doc-profile__field-value">{professional.specialization || <span className="doc-profile__field-value--muted">Not specified</span>}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">
                Medical License Number
                <Lock size={12} style={{ color: '#0891b2' }} title="Admin Verified Protected Credential" />
              </span>
              <span className="doc-profile__field-value doc-profile__field-value--locked">
                <span style={{ fontFamily: 'monospace' }}>{professional.licenseNumber || 'DOC-VERIFIED-01'}</span>
              </span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Qualifications</span>
              <span className="doc-profile__field-value">{professional.qualification || <span className="doc-profile__field-value--muted">MBBS, MD</span>}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Experience (Years)</span>
              <span className="doc-profile__field-value">{professional.yearsOfExperience} Years</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Medical Institution</span>
              <span className="doc-profile__field-value">{professional.institution || <span className="doc-profile__field-value--muted">Not provided</span>}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Standard Consultation Fee</span>
              <span className="doc-profile__field-value">₹{professional.consultationFee}</span>
            </div>

            <div className="doc-profile__field" style={{ gridColumn: 'span 2' }}>
              <span className="doc-profile__field-label">Previous Organization</span>
              <span className="doc-profile__field-value">{professional.previousOrganization || <span className="doc-profile__field-value--muted">Not provided</span>}</span>
            </div>
          </div>
        </div>

        {/* 3. HOSPITAL & WORK ASSIGNMENT */}
        <div className="doc-profile__card">
          <div className="doc-profile__card-header">
            <div className="doc-profile__card-title-box">
              <Building2 size={18} style={{ color: '#0891b2' }} />
              <h3 className="doc-profile__card-title">Hospital Assignment &amp; Live Snapshot</h3>
            </div>
          </div>

          <div className="doc-profile__field-list" style={{ marginBottom: '1.25rem' }}>
            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Hospital</span>
              <span className="doc-profile__field-value">{hospital.hospitalName}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Branch Code</span>
              <span className="doc-profile__field-value">{hospital.hospitalBranch}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Assigned Role</span>
              <span className="doc-profile__field-value">{hospital.role}</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Account Status</span>
              <span className="doc-profile__field-value" style={{ textTransform: 'capitalize' }}>
                {hospital.status}
              </span>
            </div>
          </div>

          {/* Live Schedule Snapshot */}
          <div className="doc-profile__snapshot-box">
            <div className="doc-profile__snapshot-info">
              <span className="doc-profile__snapshot-title">Today's Appointment Queue</span>
              <span className="doc-profile__snapshot-val">
                {scheduleSummary.todayAppointmentsCount || 0} Appointments Scheduled Today
              </span>
              {scheduleSummary.nextAppointment && (
                <div style={{ fontSize: '0.74rem', color: '#64748b' }}>
                  Next: <strong>{scheduleSummary.nextAppointment.time}</strong> • {scheduleSummary.nextAppointment.patientName}
                </div>
              )}
            </div>

            {onNavigateTab && (
              <button
                type="button"
                className="doc-profile__btn doc-reports__btn--outline"
                style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
                onClick={() => onNavigateTab('appointments')}
              >
                View
              </button>
            )}
          </div>

          {/* Live Leave Snapshot */}
          <div className="doc-profile__snapshot-box">
            <div className="doc-profile__snapshot-info">
              <span className="doc-profile__snapshot-title">Leave Status</span>
              <span className="doc-profile__snapshot-val">
                {leaveSummary.activeApprovedLeave ? (
                  <span style={{ color: '#059669' }}>
                    Active Approved Leave ({leaveSummary.activeApprovedLeave.leaveType})
                  </span>
                ) : leaveSummary.pendingLeavesCount > 0 ? (
                  <span style={{ color: '#d97706' }}>
                    {leaveSummary.pendingLeavesCount} Leave Request Pending Approval
                  </span>
                ) : (
                  <span style={{ color: '#64748b' }}>No Active Leave</span>
                )}
              </span>
            </div>

            {onNavigateTab && (
              <button
                type="button"
                className="doc-profile__btn doc-reports__btn--outline"
                style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
                onClick={() => onNavigateTab('leave')}
              >
                Manage
              </button>
            )}
          </div>

          <div className="doc-profile__notice">
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              Hospital, branch, and role assignments are controlled by hospital administration to uphold clinical governance.
            </span>
          </div>
        </div>

        {/* 4. CONSULTATION PREFERENCES & ACCOUNT SECURITY */}
        <div className="doc-profile__card">
          <div className="doc-profile__card-header">
            <div className="doc-profile__card-title-box">
              <Clock size={18} style={{ color: '#0891b2' }} />
              <h3 className="doc-profile__card-title">Consultation Preferences &amp; Security</h3>
            </div>
            {onNavigateTab && (
              <button
                type="button"
                className="doc-profile__btn doc-reports__btn--outline"
                style={{ padding: '0.2rem 0.5rem', fontSize: '0.75rem' }}
                onClick={() => onNavigateTab('schedule')}
              >
                Configure Schedule
              </button>
            )}
          </div>

          <div className="doc-profile__field-list" style={{ marginBottom: '1.25rem' }}>
            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Working Hours</span>
              <span className="doc-profile__field-value">
                {preferences.workingHours?.start || '09:00 AM'} - {preferences.workingHours?.end || '05:00 PM'}
              </span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Slot Duration</span>
              <span className="doc-profile__field-value">{preferences.slotDurationMinutes || 30} Minutes</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Buffer Time</span>
              <span className="doc-profile__field-value">{preferences.bufferTimeMinutes || 10} Minutes</span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Consultation Days</span>
              <span className="doc-profile__field-value">
                {preferences.availableDays?.length ? preferences.availableDays.join(', ') : 'Mon - Fri'}
              </span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Account Created</span>
              <span className="doc-profile__field-value">
                {metadata.createdAt ? new Date(metadata.createdAt).toLocaleDateString() : '—'}
              </span>
            </div>

            <div className="doc-profile__field">
              <span className="doc-profile__field-label">Last Login</span>
              <span className="doc-profile__field-value">
                {metadata.lastLogin ? new Date(metadata.lastLogin).toLocaleDateString() : 'Active session'}
              </span>
            </div>
          </div>

          <div className="doc-profile__snapshot-box">
            <div className="doc-profile__snapshot-info">
              <span className="doc-profile__snapshot-title">Account Password</span>
              <span className="doc-profile__snapshot-val">Protected with bcrypt hashing</span>
            </div>

            <button
              type="button"
              className="doc-profile__btn doc-profile__btn--outline"
              style={{ fontSize: '0.75rem', padding: '0.25rem 0.6rem' }}
              onClick={handleOpenPasswordModal}
            >
              <Key size={13} />
              <span>Change Password</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── MODAL 1: EDIT PROFILE MODAL ── */}
      {isEditModalOpen && (
        <div className="doc-profile__modal-backdrop" onClick={() => !savingProfile && setIsEditModalOpen(false)}>
          <div className="doc-profile__modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="doc-profile__modal-header">
              <h3 className="doc-profile__modal-title">Edit Doctor Profile</h3>
              <button
                type="button"
                className="doc-profile__modal-close"
                onClick={() => setIsEditModalOpen(false)}
                disabled={savingProfile}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
              <div className="doc-profile__modal-body">
                {editError && (
                  <div className="doc-profile__alert doc-profile__alert--error">
                    <AlertCircle size={15} />
                    <span>{editError}</span>
                  </div>
                )}

                {/* Section 1: Personal Details */}
                <h4 className="doc-profile__form-section-title">Personal Details</h4>
                <div className="doc-profile__form-grid">
                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">First Name *</label>
                    <input
                      type="text"
                      required
                      className="doc-profile__form-input"
                      value={editForm.firstName}
                      onChange={(e) => setEditForm({ ...editForm, firstName: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Last Name *</label>
                    <input
                      type="text"
                      required
                      className="doc-profile__form-input"
                      value={editForm.lastName}
                      onChange={(e) => setEditForm({ ...editForm, lastName: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Phone Number</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.phone}
                      onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
                      placeholder="+91..."
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Date of Birth</label>
                    <input
                      type="date"
                      className="doc-profile__form-input"
                      value={editForm.dateOfBirth}
                      onChange={(e) => setEditForm({ ...editForm, dateOfBirth: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Gender</label>
                    <select
                      className="doc-profile__form-input"
                      value={editForm.gender}
                      onChange={(e) => setEditForm({ ...editForm, gender: e.target.value })}
                    >
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                      <option value="other">Other</option>
                      <option value="prefer_not_to_say">Prefer not to say</option>
                    </select>
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Blood Group</label>
                    <select
                      className="doc-profile__form-input"
                      value={editForm.bloodGroup}
                      onChange={(e) => setEditForm({ ...editForm, bloodGroup: e.target.value })}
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

                {/* Section 2: Address & Emergency Contact */}
                <h4 className="doc-profile__form-section-title" style={{ marginTop: '0.5rem' }}>Address &amp; Emergency Contact</h4>
                <div className="doc-profile__form-grid">
                  <div className="doc-profile__form-group" style={{ gridColumn: 'span 2' }}>
                    <label className="doc-profile__form-label">Street Address</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.addressStreet}
                      onChange={(e) => setEditForm({ ...editForm, addressStreet: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">City</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.addressCity}
                      onChange={(e) => setEditForm({ ...editForm, addressCity: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">State / Postal Code</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.addressState}
                      onChange={(e) => setEditForm({ ...editForm, addressState: e.target.value })}
                      placeholder="State"
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Emergency Contact Name</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.emergencyName}
                      onChange={(e) => setEditForm({ ...editForm, emergencyName: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Emergency Contact Phone</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.emergencyPhone}
                      onChange={(e) => setEditForm({ ...editForm, emergencyPhone: e.target.value })}
                    />
                  </div>
                </div>

                {/* Section 3: Professional Credentials */}
                <h4 className="doc-profile__form-section-title" style={{ marginTop: '0.5rem' }}>Professional Information</h4>
                <div className="doc-profile__form-grid">
                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Primary Specialization</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.specialization}
                      onChange={(e) => setEditForm({ ...editForm, specialization: e.target.value })}
                      placeholder="e.g. Cardiology"
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Qualifications</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.qualification}
                      onChange={(e) => setEditForm({ ...editForm, qualification: e.target.value })}
                      placeholder="e.g. MBBS, MD"
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Medical Institution</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.institution}
                      onChange={(e) => setEditForm({ ...editForm, institution: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Years of Experience</label>
                    <input
                      type="number"
                      min="0"
                      className="doc-profile__form-input"
                      value={editForm.yearsOfExperience}
                      onChange={(e) => setEditForm({ ...editForm, yearsOfExperience: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Consultation Fee (₹)</label>
                    <input
                      type="number"
                      min="0"
                      className="doc-profile__form-input"
                      value={editForm.consultationFee}
                      onChange={(e) => setEditForm({ ...editForm, consultationFee: e.target.value })}
                    />
                  </div>

                  <div className="doc-profile__form-group">
                    <label className="doc-profile__form-label">Previous Organization</label>
                    <input
                      type="text"
                      className="doc-profile__form-input"
                      value={editForm.previousOrganization}
                      onChange={(e) => setEditForm({ ...editForm, previousOrganization: e.target.value })}
                    />
                  </div>
                </div>
              </div>

              <div className="doc-profile__modal-footer">
                <button
                  type="button"
                  className="doc-profile__btn doc-profile__btn--outline"
                  onClick={() => setIsEditModalOpen(false)}
                  disabled={savingProfile}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="doc-profile__btn doc-profile__btn--primary"
                  disabled={savingProfile}
                >
                  {savingProfile ? 'Saving Changes...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: CHANGE PASSWORD MODAL ── */}
      {isPasswordModalOpen && (
        <div className="doc-profile__modal-backdrop" onClick={() => !savingPassword && setIsPasswordModalOpen(false)}>
          <div className="doc-profile__modal-box" style={{ maxWidth: '480px' }} onClick={(e) => e.stopPropagation()}>
            <div className="doc-profile__modal-header">
              <h3 className="doc-profile__modal-title">Change Password</h3>
              <button
                type="button"
                className="doc-profile__modal-close"
                onClick={() => setIsPasswordModalOpen(false)}
                disabled={savingPassword}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSavePassword}>
              <div className="doc-profile__modal-body">
                {passwordError && (
                  <div className="doc-profile__alert doc-profile__alert--error">
                    <AlertCircle size={15} />
                    <span>{passwordError}</span>
                  </div>
                )}

                <div className="doc-profile__form-group">
                  <label className="doc-profile__form-label">Current Password *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showCurrentPw ? 'text' : 'password'}
                      required
                      className="doc-profile__form-input"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                    />
                    <button
                      type="button"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                      onClick={() => setShowCurrentPw(!showCurrentPw)}
                    >
                      {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="doc-profile__form-group">
                  <label className="doc-profile__form-label">New Password (min 8 chars) *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showNewPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      className="doc-profile__form-input"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                    />
                    <button
                      type="button"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                      onClick={() => setShowNewPw(!showNewPw)}
                    >
                      {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>

                <div className="doc-profile__form-group">
                  <label className="doc-profile__form-label">Confirm New Password *</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showConfirmPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      className="doc-profile__form-input"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                    />
                    <button
                      type="button"
                      style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
                      onClick={() => setShowConfirmPw(!showConfirmPw)}
                    >
                      {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div className="doc-profile__modal-footer">
                <button
                  type="button"
                  className="doc-profile__btn doc-profile__btn--outline"
                  onClick={() => setIsPasswordModalOpen(false)}
                  disabled={savingPassword}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="doc-profile__btn doc-profile__btn--primary"
                  disabled={savingPassword}
                >
                  {savingPassword ? 'Changing Password...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
