/**
 * Staff Provisioning Modal Component
 * 
 * Secure modal dialog for Hospital Admin and Super Admin to provision
 * staff accounts (Doctor, Nurse, Pharmacist, Lab Technician, Radiologist,
 * Receptionist, Billing Staff, HR Staff, OT Staff, etc.).
 * 
 * Three Distinct Fields Architecture:
 * 1. Assigned Staff Role: Defines employee job function (Doctor, Nurse, etc.)
 * 2. Department: Actual hospital department (Cardiology, Nursing Services, Pharmacy, etc.)
 * 3. Specialization / Title: Clinical specialization or title (Cardiologist, Staff Nurse, etc.)
 * 
 * Password Architecture:
 * - Manual Temporary Password.
 * - Hospital Admin enters the temporary password directly in the Add Staff form.
 * - Backend securely hashes it with bcrypt and sets mustChangePassword = true.
 * - Staff member logs in using Staff Email Address and temporary password.
 * - Staff member is forced to change the temporary password on first login.
 */

import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  UserPlus,
  X,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  Eye,
  EyeOff,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { superadminService } from '../../services/superadmin.service';
import { hospitalAdminService } from '../../services/hospitalAdmin.service';
import {
  CANONICAL_STAFF_ROLES,
  STANDARD_DEPARTMENT_TEMPLATES,
  isDepartmentRecommendedForRole,
  isDepartmentCompatibleWithRole,
  getSpecializationSuggestionsForRole,
  getSpecializationPlaceholder,
} from '../../utils/staffRoleDepartmentConfig';

function generateQuickPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*';
  let pwd = 'Hms@';
  for (let i = 0; i < 8; i++) {
    pwd += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return pwd;
}

export default function StaffProvisioningModal({
  isOpen,
  onClose,
  onSuccess,
  mode = 'staff_only',
  allowHospitalAdminRole = false,
}) {
  const isHospitalAdminOnly = mode === 'hospital_admin_only' || allowHospitalAdminRole === true;

  // Active hospital departments loaded dynamically from backend
  const [hospitalDepartments, setHospitalDepartments] = useState([]);
  const [loadingDepts, setLoadingDepts] = useState(false);

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    role: isHospitalAdminOnly ? 'HOSPITAL_ADMIN' : 'DOCTOR',
    department: '',
    specialization: isHospitalAdminOnly ? 'Hospital Administration' : '',
    qualification: '',
    licenseNumber: '',
    password: '',
    status: 'active',
  });

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successInfo, setSuccessInfo] = useState(null);

  // Fetch departments dynamically for current hospital
  const fetchDepartments = useCallback(async () => {
    setLoadingDepts(true);
    try {
      const res = await hospitalAdminService.getDepartments({ limit: 100, status: 'active' });
      const rawData = res?.data?.data || res?.data || [];
      const list = Array.isArray(rawData) ? rawData : (rawData.departments || []);
      if (list && list.length > 0) {
        setHospitalDepartments(list);
      } else {
        // Fallback to standard department templates if none yet configured
        setHospitalDepartments(STANDARD_DEPARTMENT_TEMPLATES);
      }
    } catch {
      setHospitalDepartments(STANDARD_DEPARTMENT_TEMPLATES);
    } finally {
      setLoadingDepts(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      fetchDepartments();
    }
  }, [isOpen, fetchDepartments]);

  // Available roles for the select input
  const selectableRoles = useMemo(() => {
    if (isHospitalAdminOnly) {
      return [{ value: 'HOSPITAL_ADMIN', label: 'Hospital Administrator (HOSPITAL_ADMIN)' }];
    }
    return CANONICAL_STAFF_ROLES.filter((r) => r.value !== 'HOSPITAL_ADMIN');
  }, [isHospitalAdminOnly]);

  // Group departments into Recommended vs Other for the currently selected role
  const { recommendedDepts, otherDepts } = useMemo(() => {
    const rec = [];
    const oth = [];
    hospitalDepartments.forEach((dept) => {
      if (dept && dept.isActive === false) return;
      const name = typeof dept === 'string' ? dept : dept.name;
      if (!name) return;
      if (isDepartmentRecommendedForRole(formData.role, dept)) {
        rec.push(name);
      } else {
        oth.push(name);
      }
    });
    return { recommendedDepts: rec, otherDepts: oth };
  }, [hospitalDepartments, formData.role]);

  // Preselection heuristic when hospital departments finish loading or role changes:
  // Requirement 9: Exactly one recommended department available -> preselect it (active and in hospital)
  // Requirement 10: Multiple recommended (> 1) -> let administrator choose (department = '')
  // Requirement 11: Zero recommended (0) -> leave blank (warning banner renders)
  useEffect(() => {
    if (loadingDepts || hospitalDepartments.length === 0) return;

    setFormData((prev) => {
      // If currently selected department is already valid in this hospital and compatible, keep it
      if (prev.department) {
        const activeDepts = hospitalDepartments.filter((d) => d && d.isActive !== false);
        const isStillInList = activeDepts.some((d) => {
          const name = typeof d === 'string' ? d : d.name;
          return name === prev.department;
        });
        const isCompat = isDepartmentCompatibleWithRole(prev.role, prev.department);
        if (isStillInList && isCompat) {
          return prev;
        }
      }

      // Apply single-recommended preselection or prompt for manual choice
      if (recommendedDepts.length === 1) {
        return { ...prev, department: recommendedDepts[0] };
      } else {
        return prev.department ? { ...prev, department: '' } : prev;
      }
    });
  }, [loadingDepts, hospitalDepartments, recommendedDepts]);

  // Role label helper
  const currentRoleLabel = useMemo(() => {
    const found = selectableRoles.find((r) => r.value === formData.role);
    return found ? found.label : formData.role;
  }, [selectableRoles, formData.role]);

  // Contextual specialization suggestions
  const specializationSuggestions = useMemo(() => {
    return getSpecializationSuggestionsForRole(formData.role);
  }, [formData.role]);

  // Contextual specialization placeholder
  const specializationPlaceholder = useMemo(() => {
    return getSpecializationPlaceholder(formData.role);
  }, [formData.role]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => {
      const next = { ...prev, [name]: value };

      if (name === 'role') {
        const newRole = value;
        // Compute recommended departments for the new role from active hospital departments
        const activeDepts = hospitalDepartments.filter((d) => d && d.isActive !== false);
        const newRecDepts = activeDepts
          .filter((d) => isDepartmentRecommendedForRole(newRole, d))
          .map((d) => (typeof d === 'string' ? d : d.name));

        // Requirement 9: When exactly one recommended department is available, preselect it
        if (newRecDepts.length === 1) {
          next.department = newRecDepts[0];
        } else if (newRecDepts.length > 1) {
          // Requirement 10: When multiple valid departments are available, let administrator choose.
          // If the previously selected department is in the new recommended list, keep it; otherwise blank.
          if (prev.department && newRecDepts.includes(prev.department)) {
            next.department = prev.department;
          } else {
            next.department = '';
          }
        } else {
          // Requirement 11: When zero recommended departments exist, do not silently assign unrelated
          next.department = '';
        }

        // Reset or contextualize specialization if it was empty or matched previous role preset
        const prevRoleSuggestions = getSpecializationSuggestionsForRole(prev.role);
        if (prevRoleSuggestions.includes(prev.specialization)) {
          next.specialization = '';
        }
      }

      return next;
    });
    setError('');
  };

  const handleSelectSpecializationSuggestion = (sug) => {
    setFormData((prev) => ({ ...prev, specialization: sug }));
  };

  const handleGeneratePassword = () => {
    const generated = generateQuickPassword();
    setFormData((prev) => ({ ...prev, password: generated }));
    setShowPassword(true);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.firstName || !formData.firstName.trim()) {
      setError('First Name is required.');
      return;
    }

    if (!formData.lastName || !formData.lastName.trim()) {
      setError('Last Name is required.');
      return;
    }

    const cleanEmail = formData.email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Staff Email Address is required.');
      return;
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(cleanEmail)) {
      setError('Please enter a valid Staff Email Address (e.g. doctor@hospital.org).');
      return;
    }

    if (formData.phone && formData.phone.trim()) {
      const cleanPhone = formData.phone.trim();
      const digits = cleanPhone.replace(/\D/g, '');
      const validPhoneChars = /^[0-9+()\-.\s]+$/;
      if (!validPhoneChars.test(cleanPhone) || digits.length < 7 || digits.length > 15) {
        setError('Please enter a valid contact phone number format.');
        return;
      }
    }

    if (!formData.role) {
      setError('Assigned Staff Role is required.');
      return;
    }

    if (!formData.department || !formData.department.trim()) {
      setError(`Please select a valid department for ${currentRoleLabel}.`);
      return;
    }

    if (!isDepartmentCompatibleWithRole(formData.role, formData.department)) {
      setError(
        `Department '${formData.department}' is not compatible with role '${currentRoleLabel}'. Please select a relevant department.`
      );
      return;
    }

    if (!formData.password || formData.password.trim().length < 8) {
      setError('Please enter a temporary password of at least 8 characters.');
      return;
    }

    setLoading(true);

    try {
      const payload = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: cleanEmail,
        phone: formData.phone.trim(),
        role: isHospitalAdminOnly ? 'HOSPITAL_ADMIN' : formData.role,
        department: formData.department.trim(),
        specialization: formData.specialization.trim(),
        qualification: formData.qualification.trim(),
        licenseNumber: formData.licenseNumber.trim(),
        password: formData.password.trim(),
        status: formData.status,
      };

      const apiService = isHospitalAdminOnly ? superadminService : hospitalAdminService;
      const res = await apiService.createStaffUser(payload);
      const createdUser = res?.data?.user || res?.user || res?.data;

      setSuccessInfo({
        user: createdUser,
        role: payload.role,
        department: payload.department,
        specialization: payload.specialization,
        email: payload.email,
        name: `${payload.firstName} ${payload.lastName}`.trim(),
      });

      if (onSuccess) {
        onSuccess(createdUser);
      }
    } catch (err) {
      const msg = err.message || err.response?.data?.message || 'Failed to provision staff account.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setSuccessInfo(null);
    setError('');
    setShowPassword(false);
    onClose();
  };

  return (
    <div className="hms-modal-backdrop" onClick={handleClose}>
      <div
        className="hms-modal"
        style={{ maxWidth: '660px', maxHeight: '92vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '8px',
                background: 'rgba(8, 145, 178, 0.1)',
                color: 'var(--color-primary, #0891b2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <UserPlus size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {isHospitalAdminOnly ? 'Provision Hospital Administrator' : 'Provision Staff Account'}
              </h3>
              <p style={{ margin: '0.15rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                {isHospitalAdminOnly
                  ? 'Create an authorized Hospital Administrator account to manage hospital operations and staff.'
                  : 'Assign employee role, configure department assignment, and issue temporary login credentials.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="hms-modal__close-btn"
            style={{ position: 'static' }}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* SUCCESS CONFIRMATION STATE */}
        {successInfo ? (
          <div style={{ textAlign: 'center', padding: '1rem 0' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.12)',
                color: 'var(--color-success, #10b981)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '1rem',
              }}
            >
              <CheckCircle2 size={32} />
            </div>
            <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '1.15rem', color: 'var(--text-primary)' }}>
              {isHospitalAdminOnly
                ? 'Hospital Administrator Provisioned Successfully'
                : 'Staff Account Provisioned Successfully'}
            </h4>
            <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              The staff profile and database records have been established with designated department and role.
            </p>

            {/* DETAILS CARD */}
            <div
              style={{
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '10px',
                padding: '1.25rem',
                textAlign: 'left',
                marginBottom: '1.5rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Full Name:</span>
                <strong style={{ color: 'var(--text-primary)' }}>{successInfo.name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Assigned Staff Role:</span>
                <span className="badge badge--primary" style={{ background: '#0891b2', color: '#fff' }}>
                  {successInfo.role}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Department:</span>
                <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{successInfo.department}</span>
              </div>
              {successInfo.specialization && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.85rem' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Specialization / Title:</span>
                  <span style={{ color: 'var(--text-primary)' }}>{successInfo.specialization}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem', fontSize: '0.85rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Staff Email Address:</span>
                <strong style={{ color: 'var(--color-primary, #0891b2)' }}>{successInfo.email}</strong>
              </div>

              {/* CREDENTIALS / NEXT STEPS NOTICE */}
              <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px solid var(--border-color)' }}>
                <div
                  style={{
                    background: 'rgba(8, 145, 178, 0.08)',
                    border: '1px solid rgba(8, 145, 178, 0.25)',
                    borderRadius: '8px',
                    padding: '0.85rem',
                    display: 'flex',
                    gap: '0.65rem',
                    alignItems: 'flex-start',
                  }}
                >
                  <KeyRound size={18} color="#0891b2" style={{ flexShrink: 0, marginTop: '2px' }} />
                  <div style={{ fontSize: '0.8rem', lineHeight: 1.45, color: 'var(--text-primary)' }}>
                    <strong>Account Ready for First Login:</strong>
                    <div style={{ marginTop: '0.2rem', color: 'var(--text-secondary)' }}>
                      Provide the <strong>Staff Email Address</strong> (<code>{successInfo.email}</code>) and temporary password directly to the staff member.
                      They can log in immediately at the HMS login page and will be required to change their temporary password upon first login before accessing their dashboard.
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => {
                  setSuccessInfo(null);
                  setFormData({
                    firstName: '',
                    lastName: '',
                    email: '',
                    phone: '',
                    role: isHospitalAdminOnly ? 'HOSPITAL_ADMIN' : 'DOCTOR',
                    department: '',
                    specialization: isHospitalAdminOnly ? 'Hospital Administration' : '',
                    qualification: '',
                    licenseNumber: '',
                    password: '',
                    status: 'active',
                  });
                  setShowPassword(false);
                }}
                className="btn btn--outline"
              >
                {isHospitalAdminOnly ? 'Provision Another Admin' : 'Provision Another Staff'}
              </button>
              <button type="button" onClick={handleClose} className="btn btn--primary">
                Done
              </button>
            </div>
          </div>
        ) : (
          /* PROVISIONING FORM */
          <form onSubmit={handleSubmit}>
            {error && (
              <div className="alert alert--danger" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertCircle size={18} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              {/* SECTION 1: NAME */}
              <div className="hms-form-row">
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>First Name *</label>
                  <input
                    type="text"
                    required
                    name="firstName"
                    placeholder="e.g. John"
                    value={formData.firstName}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', fontSize: '0.85rem' }}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Last Name *</label>
                  <input
                    type="text"
                    required
                    name="lastName"
                    placeholder="e.g. Smith"
                    value={formData.lastName}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              {/* SECTION 2: CONTACT */}
              <div className="hms-form-row">
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Staff Email Address *</label>
                  <input
                    type="email"
                    required
                    name="email"
                    placeholder="e.g. doctor@hospital.org"
                    value={formData.email}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', fontSize: '0.85rem' }}
                  />
                </div>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>Contact Phone</label>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="+1 (555) 012-3456"
                    value={formData.phone}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              {/* SECTION 3: ROLE & DEPARTMENT (Distinct Fields with Contextual Mapping) */}
              <div className="hms-form-row">
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                    {isHospitalAdminOnly ? 'Administrative Role *' : 'Assigned Staff Role *'}
                  </label>
                  <select
                    name="role"
                    value={formData.role}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', padding: '0 1.75rem 0 0.85rem', fontSize: '0.85rem', lineHeight: 'normal', boxSizing: 'border-box' }}
                    disabled={isHospitalAdminOnly}
                  >
                    {selectableRoles.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                  <span style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: '0.25rem', display: 'block' }}>
                    Defines the staff member's system function and operational permissions.
                  </span>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                    Department *
                  </label>
                  <select
                    name="department"
                    value={formData.department}
                    onChange={handleChange}
                    required
                    className="form-input"
                    style={{
                      height: '38px',
                      padding: '0 1.75rem 0 0.85rem',
                      fontSize: '0.85rem',
                      lineHeight: 'normal',
                      boxSizing: 'border-box',
                      borderColor: !formData.department ? '#f59e0b' : undefined,
                    }}
                  >
                    <option value="">
                      {loadingDepts
                        ? 'Loading hospital departments...'
                        : recommendedDepts.length > 1
                        ? `-- Select ${currentRoleLabel}'s Department (${recommendedDepts.length} available) --`
                        : '-- Select Assigned Department --'}
                    </option>

                    {recommendedDepts.length > 0 && (
                      <optgroup label={`Recommended for ${currentRoleLabel} (${recommendedDepts.length})`}>
                        {recommendedDepts.map((deptName) => (
                          <option key={deptName} value={deptName}>
                            {deptName}
                          </option>
                        ))}
                      </optgroup>
                    )}

                    {otherDepts.length > 0 && (
                      <optgroup label={`Other Hospital Departments (${otherDepts.length})`}>
                        {otherDepts.map((deptName) => (
                          <option key={deptName} value={deptName}>
                            {deptName}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>

                  {/* Empty state or guidance banner */}
                  {recommendedDepts.length === 0 && !loadingDepts && (
                    <div
                      style={{
                        marginTop: '0.35rem',
                        fontSize: '0.725rem',
                        color: '#d97706',
                        background: 'rgba(245, 158, 11, 0.08)',
                        padding: '0.35rem 0.5rem',
                        borderRadius: '4px',
                      }}
                    >
                      No specific recommended department is currently configured for {currentRoleLabel}. You may select an available hospital department above.
                    </div>
                  )}

                  {!formData.department && (
                    <span style={{ fontSize: '0.725rem', color: '#d97706', marginTop: '0.25rem', display: 'block' }}>
                      Please select the employee's assigned working department.
                    </span>
                  )}
                </div>
              </div>

              {/* SECTION 4: SPECIALIZATION / TITLE & REGISTRATION */}
              <div className="hms-form-row">
                <div className="form-group" style={{ margin: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                    <label className="form-label" style={{ fontSize: '0.8rem', margin: 0 }}>
                      Specialization / Title
                    </label>
                    <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Optional / Designation</span>
                  </div>
                  <input
                    type="text"
                    name="specialization"
                    placeholder={specializationPlaceholder}
                    value={formData.specialization}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', fontSize: '0.85rem' }}
                  />

                  {/* Suggestion Chips */}
                  {specializationSuggestions.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.35rem', marginTop: '0.4rem' }}>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '2px' }}>
                        <Sparkles size={11} color="#0891b2" /> Suggestions:
                      </span>
                      {specializationSuggestions.slice(0, 4).map((sug) => {
                        const isSelected = formData.specialization === sug;
                        return (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => handleSelectSpecializationSuggestion(sug)}
                            style={{
                              fontSize: '0.7rem',
                              padding: '0.12rem 0.45rem',
                              borderRadius: '9999px',
                              border: isSelected ? '1px solid #0891b2' : '1px solid var(--border-color)',
                              background: isSelected ? '#0891b2' : 'var(--bg-surface)',
                              color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                              cursor: 'pointer',
                              lineHeight: 1.2,
                              transition: 'all 0.15s ease',
                            }}
                          >
                            {sug}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.8rem' }}>
                    {formData.role === 'DOCTOR' || formData.role === 'NURSE' || formData.role === 'PHARMACIST'
                      ? 'Medical License / Reg Number'
                      : 'Staff / License ID'}
                  </label>
                  <input
                    type="text"
                    name="licenseNumber"
                    placeholder={formData.role === 'DOCTOR' ? 'e.g. MED-REG-7819' : 'e.g. LIC-STAFF-1029'}
                    value={formData.licenseNumber}
                    onChange={handleChange}
                    className="form-input"
                    style={{ height: '38px', fontSize: '0.85rem' }}
                  />
                </div>
              </div>

              {/* SECTION 5: MANUAL TEMPORARY PASSWORD */}
              <div
                style={{
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '1rem',
                  marginTop: '0.25rem',
                }}
              >
                <div style={{ marginBottom: '0.75rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <label className="form-label" style={{ margin: 0, fontSize: '0.8rem', fontWeight: 600 }}>
                      Temporary Login Password *
                    </label>
                    <button
                      type="button"
                      onClick={handleGeneratePassword}
                      className="btn btn--outline btn--sm"
                      style={{ fontSize: '0.72rem', padding: '0.15rem 0.5rem', height: '24px', display: 'flex', alignItems: 'center', gap: '0.25rem' }}
                      title="Generate a random password suggestion"
                    >
                      <RefreshCw size={11} />
                      <span>Suggest Strong Password</span>
                    </button>
                  </div>

                  <div style={{ position: 'relative' }}>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      name="password"
                      placeholder="Enter temporary password (min 8 chars)"
                      value={formData.password}
                      onChange={handleChange}
                      className="form-input"
                      style={{
                        height: '38px',
                        fontSize: '0.85rem',
                        paddingRight: '38px',
                        fontFamily: showPassword ? 'monospace' : 'inherit',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      style={{
                        position: 'absolute',
                        right: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'none',
                        border: 'none',
                        color: 'var(--text-secondary)',
                        cursor: 'pointer',
                        padding: '2px',
                      }}
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                  <div style={{ fontSize: '0.725rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.35 }}>
                    This temporary password will be securely hashed with bcrypt. The staff member will be required to change it upon first login before accessing their dashboard.
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '0.65rem', borderTop: '1px solid var(--border-color)' }}>
                  <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Initial Account Status:</span>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleChange}
                    className="form-input form-input--sm"
                    style={{
                      width: '135px',
                      height: '36px',
                      padding: '0 1.5rem 0 0.75rem',
                      fontSize: '0.85rem',
                      lineHeight: 'normal',
                      boxSizing: 'border-box',
                      cursor: 'pointer',
                    }}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
            </div>

            {/* ACTION BUTTONS */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
              <button type="button" onClick={handleClose} className="btn btn--outline" disabled={loading}>
                Cancel
              </button>
              <button type="submit" disabled={loading} className="btn btn--primary" style={{ minWidth: '200px' }}>
                {loading ? 'Provisioning...' : 'Provision Staff Account'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
