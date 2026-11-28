/**
 * Employee Form Modal (Add & Edit Employee)
 * 
 * Supports both creating new staff members and updating existing employee records.
 * Organized into 6 clear sections:
 * A. Personal Information
 * B. Address Information (with "Copy to Permanent" toggle)
 * C. Emergency Contact
 * D. Employment Information (ID, Role, Designation, Department, Branch)
 * E. Professional & Qualification Information
 * F. Initial Document Attachment (Optional)
 */

import { useState, useEffect } from 'react';
import {
  X,
  User,
  MapPin,
  PhoneCall,
  Briefcase,
  Award,
  UploadCloud,
  AlertCircle,
  Save,
  Check,
} from 'lucide-react';
import { hrService } from '../../../../services/hr.service';

const DEPARTMENTS = [
  'General Medicine',
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'General Surgery',
  'Emergency Medicine',
  'Nursing Services',
  'Pharmacy Services',
  'Pathology & Laboratory',
  'Radiology & Imaging',
  'Front Desk & Patient Services',
  'Billing & Accounts',
  'Human Resources',
  'Administration',
];

const SYSTEM_ROLES = [
  { value: 'STAFF', label: 'General Hospital Staff (STAFF)' },
  { value: 'DOCTOR', label: 'Doctor / Physician (DOCTOR)' },
  { value: 'NURSE', label: 'Registered Nurse (NURSE)' },
  { value: 'RECEPTIONIST', label: 'Front Desk Receptionist (RECEPTIONIST)' },
  { value: 'PHARMACIST', label: 'Pharmacist (PHARMACIST)' },
  { value: 'LAB_TECHNICIAN', label: 'Laboratory Technician (LAB_TECHNICIAN)' },
  { value: 'RADIOLOGY_STAFF', label: 'Radiology & Imaging Staff (RADIOLOGY_STAFF)' },
  { value: 'BILLING_STAFF', label: 'Billing & Cashier Officer (BILLING_STAFF)' },
  { value: 'INVENTORY_STAFF', label: 'Inventory Manager (INVENTORY_STAFF)' },
  { value: 'HR_STAFF', label: 'Human Resources Officer (HR_STAFF)' },
  { value: 'HOSPITAL_ADMIN', label: 'Hospital Administrator (HOSPITAL_ADMIN)' },
];

export default function EmployeeFormModal({
  isOpen,
  mode = 'create', // 'create' | 'edit'
  initialData = null,
  onClose,
  onSuccess,
}) {
  const [activeSection, setActiveSection] = useState('personal');
  const [sameAddress, setSameAddress] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    // Personal
    firstName: '',
    middleName: '',
    lastName: '',
    email: '',
    phone: '',
    alternatePhone: '',
    dateOfBirth: '',
    gender: 'prefer_not_to_say',
    bloodGroup: 'Unknown',
    maritalStatus: 'single',
    profileImage: '',

    // Address
    street: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'USA',

    permStreet: '',
    permLine2: '',
    permCity: '',
    permState: '',
    permPostalCode: '',
    permCountry: 'USA',

    // Emergency Contact
    emergencyName: '',
    emergencyRelationship: '',
    emergencyPhone: '',
    emergencyAltPhone: '',
    emergencyAddress: '',

    // Employment
    employeeId: '',
    joiningDate: new Date().toISOString().split('T')[0],
    employmentType: 'full_time',
    status: 'active',
    designation: '',
    roleName: 'STAFF',
    department: 'General Medicine',
    hospitalBranch: 'MAIN-01',
    reportingManager: '',
    probationEndDate: '',
    noticePeriodDays: 30,

    // Professional & Qualifications
    highestQualification: '',
    qualification: '',
    specialization: '',
    yearsOfExperience: 0,
    previousOrganization: '',
    licenseNumber: '',
    licenseExpiryDate: '',

    // Initial Document
    docName: '',
    docCategory: 'resume',
    docFile: null,
  });

  useEffect(() => {
    if (initialData && mode === 'edit') {
      const e = initialData;
      setFormData({
        firstName: e.firstName || '',
        middleName: e.middleName || '',
        lastName: e.lastName || '',
        email: e.email || '',
        phone: e.phone || '',
        alternatePhone: e.alternatePhone || '',
        dateOfBirth: e.dateOfBirth ? new Date(e.dateOfBirth).toISOString().split('T')[0] : '',
        gender: e.gender || 'prefer_not_to_say',
        bloodGroup: e.bloodGroup || 'Unknown',
        maritalStatus: e.maritalStatus || 'single',
        profileImage: e.profileImage || '',

        street: e.address?.street || '',
        line2: e.address?.line2 || '',
        city: e.address?.city || '',
        state: e.address?.state || '',
        postalCode: e.address?.postalCode || '',
        country: e.address?.country || 'USA',

        permStreet: e.permanentAddress?.street || '',
        permLine2: e.permanentAddress?.line2 || '',
        permCity: e.permanentAddress?.city || '',
        permState: e.permanentAddress?.state || '',
        permPostalCode: e.permanentAddress?.postalCode || '',
        permCountry: e.permanentAddress?.country || 'USA',

        emergencyName: e.emergencyContact?.name || '',
        emergencyRelationship: e.emergencyContact?.relationship || e.emergencyContact?.relation || '',
        emergencyPhone: e.emergencyContact?.phone || '',
        emergencyAltPhone: e.emergencyContact?.alternatePhone || '',
        emergencyAddress: e.emergencyContact?.address || '',

        employeeId: e.employeeId || '',
        joiningDate: e.joiningDate ? new Date(e.joiningDate).toISOString().split('T')[0] : '',
        employmentType: e.employmentType || 'full_time',
        status: e.status || 'active',
        designation: e.designation || '',
        roleName: e.roleName || 'STAFF',
        department: e.department || 'General Medicine',
        hospitalBranch: e.hospitalBranch || e.branch || 'MAIN-01',
        reportingManager: e.reportingManager || '',
        probationEndDate: e.probationEndDate ? new Date(e.probationEndDate).toISOString().split('T')[0] : '',
        noticePeriodDays: e.noticePeriodDays || 30,

        highestQualification: e.highestQualification || e.qualification || '',
        qualification: e.qualification || '',
        specialization: e.specialization || '',
        yearsOfExperience: e.yearsOfExperience || 0,
        previousOrganization: e.previousOrganization || '',
        licenseNumber: e.licenseNumber || '',
        licenseExpiryDate: e.licenseExpiryDate ? new Date(e.licenseExpiryDate).toISOString().split('T')[0] : '',

        docName: '',
        docCategory: 'resume',
        docFile: null,
      });
    } else {
      setFormData((prev) => ({
        ...prev,
        joiningDate: new Date().toISOString().split('T')[0],
      }));
    }
  }, [initialData, mode]);

  if (!isOpen) return null;

  const handleChange = (field, value) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };
      if (sameAddress && field.startsWith('street')) updated.permStreet = value;
      if (sameAddress && field.startsWith('line2')) updated.permLine2 = value;
      if (sameAddress && field.startsWith('city')) updated.permCity = value;
      if (sameAddress && field.startsWith('state')) updated.permState = value;
      if (sameAddress && field.startsWith('postalCode')) updated.permPostalCode = value;
      if (sameAddress && field.startsWith('country')) updated.permCountry = value;
      return updated;
    });
  };

  const handleSameAddressToggle = (checked) => {
    setSameAddress(checked);
    if (checked) {
      setFormData((prev) => ({
        ...prev,
        permStreet: prev.street,
        permLine2: prev.line2,
        permCity: prev.city,
        permState: prev.state,
        permPostalCode: prev.postalCode,
        permCountry: prev.country,
      }));
    }
  };

  const handleDocFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setError('Document file exceeds 10MB limit.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setFormData((prev) => ({
        ...prev,
        docFile: {
          name: file.name,
          size: file.size,
          type: file.type || 'application/pdf',
          dataUrl: reader.result,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Validations
    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      setError('First name and last name are required.');
      setActiveSection('personal');
      return;
    }

    if (!formData.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      setError('Please provide a valid personal/official email address.');
      setActiveSection('personal');
      return;
    }

    if (!formData.phone.trim()) {
      setError('Primary phone contact is required.');
      setActiveSection('personal');
      return;
    }

    if (!formData.designation.trim() || !formData.department.trim()) {
      setError('Designation and department are required.');
      setActiveSection('employment');
      return;
    }

    setLoading(true);
    try {
      const payload = {
        firstName: formData.firstName.trim(),
        middleName: formData.middleName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim(),
        alternatePhone: formData.alternatePhone.trim(),
        dateOfBirth: formData.dateOfBirth || null,
        gender: formData.gender,
        bloodGroup: formData.bloodGroup,
        maritalStatus: formData.maritalStatus,
        profileImage: formData.profileImage,

        address: {
          street: formData.street.trim(),
          line2: formData.line2.trim(),
          city: formData.city.trim(),
          state: formData.state.trim(),
          postalCode: formData.postalCode.trim(),
          country: formData.country.trim() || 'USA',
        },
        permanentAddress: {
          street: sameAddress ? formData.street.trim() : formData.permStreet.trim(),
          line2: sameAddress ? formData.line2.trim() : formData.permLine2.trim(),
          city: sameAddress ? formData.city.trim() : formData.permCity.trim(),
          state: sameAddress ? formData.state.trim() : formData.permState.trim(),
          postalCode: sameAddress ? formData.postalCode.trim() : formData.permPostalCode.trim(),
          country: sameAddress ? (formData.country.trim() || 'USA') : (formData.permCountry.trim() || 'USA'),
        },
        emergencyContact: {
          name: formData.emergencyName.trim(),
          relationship: formData.emergencyRelationship.trim(),
          relation: formData.emergencyRelationship.trim(),
          phone: formData.emergencyPhone.trim(),
          alternatePhone: formData.emergencyAltPhone.trim(),
          address: formData.emergencyAddress.trim(),
        },

        employeeId: formData.employeeId.trim().toUpperCase(),
        joiningDate: formData.joiningDate || new Date().toISOString(),
        employmentType: formData.employmentType,
        status: formData.status,
        designation: formData.designation.trim(),
        roleName: formData.roleName,
        department: formData.department.trim(),
        hospitalBranch: formData.hospitalBranch.trim(),
        reportingManager: formData.reportingManager || null,
        probationEndDate: formData.probationEndDate || null,
        noticePeriodDays: Number(formData.noticePeriodDays) || 30,

        highestQualification: formData.highestQualification.trim(),
        qualification: formData.qualification.trim() || formData.highestQualification.trim(),
        specialization: formData.specialization.trim(),
        yearsOfExperience: Number(formData.yearsOfExperience) || 0,
        previousOrganization: formData.previousOrganization.trim(),
        licenseNumber: formData.licenseNumber.trim(),
        licenseExpiryDate: formData.licenseExpiryDate || null,
      };

      if (formData.docName && formData.docFile) {
        payload.documents = [
          {
            documentName: formData.docName.trim(),
            category: formData.docCategory,
            fileUrl: formData.docFile.dataUrl,
            originalName: formData.docFile.name,
            fileSize: formData.docFile.size,
            mimeType: formData.docFile.type,
          },
        ];
      }

      if (mode === 'create') {
        await hrService.createEmployee(payload);
      } else {
        await hrService.updateEmployee(initialData.id || initialData._id, payload);
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error('Failed to save employee:', err);
      setError(err?.response?.data?.message || 'Failed to save employee record.');
    } finally {
      setLoading(false);
    }
  };

  const sections = [
    { id: 'personal', label: '1. Personal Info', icon: User },
    { id: 'address', label: '2. Address Info', icon: MapPin },
    { id: 'emergency', label: '3. Emergency Contact', icon: PhoneCall },
    { id: 'employment', label: '4. Employment & Role', icon: Briefcase },
    { id: 'professional', label: '5. Qualifications', icon: Award },
    { id: 'documents', label: '6. Documents', icon: UploadCloud },
  ];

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
          maxWidth: '850px',
          height: '85vh',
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
          <div>
            <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: '#0f172a' }}>
              {mode === 'create' ? 'Add New Employee' : `Edit Employee Record: ${formData.firstName} ${formData.lastName}`}
            </h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
              {mode === 'create'
                ? 'Provision a complete hospital staff profile with role, department, and contact information.'
                : 'Modify employee personal details, department assignments, and credentials.'}
            </p>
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

        {/* Section Tabs */}
        <div
          style={{
            display: 'flex',
            borderBottom: '1px solid #e2e8f0',
            background: '#ffffff',
            overflowX: 'auto',
          }}
        >
          {sections.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.75rem 1rem',
                  fontSize: '0.8rem',
                  fontWeight: isActive ? 700 : 500,
                  color: isActive ? '#0891b2' : '#64748b',
                  borderBottom: isActive ? '2px solid #0891b2' : '2px solid transparent',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                <Icon size={14} />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {/* Error Banner */}
        {error && (
          <div
            style={{
              margin: '1rem 1.5rem 0 1.5rem',
              padding: '0.75rem 1rem',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: '8px',
              color: '#b91c1c',
              fontSize: '0.85rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ flex: 1, overflowY: 'auto', padding: '1.5rem', background: '#ffffff' }}>
          {/* SECTION 1: PERSONAL INFORMATION */}
          {activeSection === 'personal' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Personal Identity & Contact Information
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>First Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => handleChange('firstName', e.target.value)}
                    placeholder="e.g. Eleanor"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Middle Name</label>
                  <input
                    type="text"
                    value={formData.middleName}
                    onChange={(e) => handleChange('middleName', e.target.value)}
                    placeholder="e.g. Rose"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Last Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => handleChange('lastName', e.target.value)}
                    placeholder="e.g. Vance"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Official / Personal Email *</label>
                  <input
                    type="email"
                    required
                    value={formData.email}
                    onChange={(e) => handleChange('email', e.target.value)}
                    placeholder="eleanor.vance@hms.com"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Personal Contact Number *</label>
                  <input
                    type="tel"
                    required
                    value={formData.phone}
                    onChange={(e) => handleChange('phone', e.target.value)}
                    placeholder="+1 (555) 345-6789"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Alternate Phone</label>
                  <input
                    type="tel"
                    value={formData.alternatePhone}
                    onChange={(e) => handleChange('alternatePhone', e.target.value)}
                    placeholder="+1 (555) 987-6543"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Date of Birth</label>
                  <input
                    type="date"
                    value={formData.dateOfBirth}
                    onChange={(e) => handleChange('dateOfBirth', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Gender</label>
                  <select
                    value={formData.gender}
                    onChange={(e) => handleChange('gender', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer Not to Say</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Blood Group</label>
                  <select
                    value={formData.bloodGroup}
                    onChange={(e) => handleChange('bloodGroup', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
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

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Marital Status</label>
                  <select
                    value={formData.maritalStatus}
                    onChange={(e) => handleChange('maritalStatus', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="single">Single</option>
                    <option value="married">Married</option>
                    <option value="divorced">Divorced</option>
                    <option value="widowed">Widowed</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* SECTION 2: ADDRESS INFORMATION */}
          {activeSection === 'address' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div>
                <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                  Current Residential Address
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>Street Address</label>
                    <input
                      type="text"
                      value={formData.street}
                      onChange={(e) => handleChange('street', e.target.value)}
                      placeholder="123 Hospital Blvd, Suite 400"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>Line 2 (Apt / Bldg)</label>
                    <input
                      type="text"
                      value={formData.line2}
                      onChange={(e) => handleChange('line2', e.target.value)}
                      placeholder="Apt 4B"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>City</label>
                    <input
                      type="text"
                      value={formData.city}
                      onChange={(e) => handleChange('city', e.target.value)}
                      placeholder="Metropolis"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>State / Province</label>
                    <input
                      type="text"
                      value={formData.state}
                      onChange={(e) => handleChange('state', e.target.value)}
                      placeholder="NY"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>Postal Code</label>
                    <input
                      type="text"
                      value={formData.postalCode}
                      onChange={(e) => handleChange('postalCode', e.target.value)}
                      placeholder="10001"
                      style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                    />
                  </div>
                </div>
              </div>

              {/* Copy Toggle */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: '#f8fafc', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <input
                  type="checkbox"
                  id="sameAddress"
                  checked={sameAddress}
                  onChange={(e) => handleSameAddressToggle(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <label htmlFor="sameAddress" style={{ fontSize: '0.85rem', fontWeight: 600, color: '#334155', cursor: 'pointer' }}>
                  Permanent address is identical to current residential address
                </label>
              </div>

              {/* Permanent Address */}
              {!sameAddress && (
                <div>
                  <h4 style={{ margin: '0 0 0.75rem 0', fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                    Permanent Address
                  </h4>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>Permanent Street Address</label>
                      <input
                        type="text"
                        value={formData.permStreet}
                        onChange={(e) => handleChange('permStreet', e.target.value)}
                        placeholder="Permanent Residence"
                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>City</label>
                      <input
                        type="text"
                        value={formData.permCity}
                        onChange={(e) => handleChange('permCity', e.target.value)}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>State</label>
                      <input
                        type="text"
                        value={formData.permState}
                        onChange={(e) => handleChange('permState', e.target.value)}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>Postal Code</label>
                      <input
                        type="text"
                        value={formData.permPostalCode}
                        onChange={(e) => handleChange('permPostalCode', e.target.value)}
                        style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* SECTION 3: EMERGENCY CONTACT */}
          {activeSection === 'emergency' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Emergency Contact Details
              </h4>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Contact Person Name</label>
                  <input
                    type="text"
                    value={formData.emergencyName}
                    onChange={(e) => handleChange('emergencyName', e.target.value)}
                    placeholder="e.g. Robert Vance"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Relationship</label>
                  <input
                    type="text"
                    value={formData.emergencyRelationship}
                    onChange={(e) => handleChange('emergencyRelationship', e.target.value)}
                    placeholder="e.g. Spouse / Sibling / Parent"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Primary Phone Number</label>
                  <input
                    type="tel"
                    value={formData.emergencyPhone}
                    onChange={(e) => handleChange('emergencyPhone', e.target.value)}
                    placeholder="+1 (555) 765-4321"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Alternate Contact Phone</label>
                  <input
                    type="tel"
                    value={formData.emergencyAltPhone}
                    onChange={(e) => handleChange('emergencyAltPhone', e.target.value)}
                    placeholder="+1 (555) 987-1234"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 4: EMPLOYMENT & ROLE */}
          {activeSection === 'employment' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Employment Details & RBAC Role Assignment
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Employee ID (Leave blank to auto-generate)</label>
                  <input
                    type="text"
                    value={formData.employeeId}
                    onChange={(e) => handleChange('employeeId', e.target.value)}
                    placeholder="e.g. EMP-2026-0042"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Designation (Job Title) *</label>
                  <input
                    type="text"
                    required
                    value={formData.designation}
                    onChange={(e) => handleChange('designation', e.target.value)}
                    placeholder="e.g. Senior Charge Nurse"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>System Role (Controls Access) *</label>
                  <select
                    value={formData.roleName}
                    onChange={(e) => handleChange('roleName', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    {SYSTEM_ROLES.map((r) => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Department *</label>
                  <select
                    value={formData.department}
                    onChange={(e) => handleChange('department', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    {DEPARTMENTS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Hospital Branch</label>
                  <select
                    value={formData.hospitalBranch}
                    onChange={(e) => handleChange('hospitalBranch', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="MAIN-01">Main Hospital Campus (MAIN-01)</option>
                    <option value="NORTH-02">North Wing / Annex (NORTH-02)</option>
                    <option value="SOUTH-03">South Specialty Center (SOUTH-03)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Employment Type</label>
                  <select
                    value={formData.employmentType}
                    onChange={(e) => handleChange('employmentType', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="full_time">Full-Time Staff</option>
                    <option value="part_time">Part-Time Staff</option>
                    <option value="contract">Contractor / Agency</option>
                    <option value="intern">Resident / Medical Intern</option>
                    <option value="consultant">Visiting Consultant</option>
                    <option value="temporary">Temporary Relief</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Date of Joining</label>
                  <input
                    type="date"
                    value={formData.joiningDate}
                    onChange={(e) => handleChange('joiningDate', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Employment Status</label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleChange('status', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="active">Active</option>
                    <option value="on_probation">On Probation</option>
                    <option value="on_notice">On Notice Period</option>
                    <option value="inactive">Inactive</option>
                    <option value="resigned">Resigned</option>
                    <option value="terminated">Terminated</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Probation End Date</label>
                  <input
                    type="date"
                    value={formData.probationEndDate}
                    onChange={(e) => handleChange('probationEndDate', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 5: PROFESSIONAL & QUALIFICATIONS */}
          {activeSection === 'professional' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Qualifications, Credentials & Experience
              </h4>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Highest Qualification</label>
                  <input
                    type="text"
                    value={formData.highestQualification}
                    onChange={(e) => handleChange('highestQualification', e.target.value)}
                    placeholder="e.g. Master of Science in Nursing (MSN)"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Clinical Specialization</label>
                  <input
                    type="text"
                    value={formData.specialization}
                    onChange={(e) => handleChange('specialization', e.target.value)}
                    placeholder="e.g. Critical Care Nursing / Cardiology"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Years of Experience</label>
                  <input
                    type="number"
                    min="0"
                    value={formData.yearsOfExperience}
                    onChange={(e) => handleChange('yearsOfExperience', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Previous Employer / Hospital</label>
                  <input
                    type="text"
                    value={formData.previousOrganization}
                    onChange={(e) => handleChange('previousOrganization', e.target.value)}
                    placeholder="e.g. Metro General Hospital"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Professional License / Reg Number</label>
                  <input
                    type="text"
                    value={formData.licenseNumber}
                    onChange={(e) => handleChange('licenseNumber', e.target.value)}
                    placeholder="e.g. RN-894721"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>License Expiry Date</label>
                  <input
                    type="date"
                    value={formData.licenseExpiryDate}
                    onChange={(e) => handleChange('licenseExpiryDate', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECTION 6: DOCUMENTS (OPTIONAL) */}
          {activeSection === 'documents' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#0f172a' }}>
                Initial Employee Document Attachment (Optional)
              </h4>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#64748b' }}>
                Attach an initial resume, government ID, or employment contract. You can also upload additional documents at any time from the profile view.
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Document Title</label>
                  <input
                    type="text"
                    value={formData.docName}
                    onChange={(e) => handleChange('docName', e.target.value)}
                    placeholder="e.g. Certified Resume"
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', boxSizing: 'border-box' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Category</label>
                  <select
                    value={formData.docCategory}
                    onChange={(e) => handleChange('docCategory', e.target.value)}
                    style={{ width: '100%', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#ffffff', boxSizing: 'border-box' }}
                  >
                    <option value="resume">Resume / CV</option>
                    <option value="id_proof">Government ID</option>
                    <option value="qualification_cert">Degree / Certificate</option>
                    <option value="license">Medical License</option>
                    <option value="agreement">Employment Contract</option>
                  </select>
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>Select File (PDF, PNG, JPG, Word)</label>
                  <input
                    type="file"
                    onChange={handleDocFileChange}
                    accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
                    style={{ fontSize: '0.85rem' }}
                  />
                  {formData.docFile && (
                    <div style={{ marginTop: '0.5rem', fontSize: '0.8rem', color: '#16a34a', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Check size={14} />
                      <span>{formData.docFile.name} ({(formData.docFile.size / 1024).toFixed(1)} KB ready)</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Footer Actions */}
        <div
          style={{
            padding: '1rem 1.5rem',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            background: '#f8fafc',
          }}
        >
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {sections.map((sec, idx) => (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '50%',
                  background: activeSection === sec.id ? '#0891b2' : '#e2e8f0',
                  color: activeSection === sec.id ? '#ffffff' : '#64748b',
                  border: 'none',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {idx + 1}
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', gap: '0.6rem' }}>
            <button
              type="button"
              onClick={onClose}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '0.55rem 1rem',
                fontSize: '0.85rem',
                fontWeight: 600,
                color: '#475569',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={loading}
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
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
            >
              <Save size={16} />
              <span>{loading ? 'Saving Record...' : mode === 'create' ? 'Create Employee' : 'Save Changes'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

