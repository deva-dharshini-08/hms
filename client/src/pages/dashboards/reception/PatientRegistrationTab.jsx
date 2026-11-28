/**
 * Patient Registration Tab
 * Reception & Front Desk Module
 * 
 * End-to-End Enterprise Patient Registration:
 * - 4-Step Stepper: Personal & Contact, Emergency & ID, Medical & Insurance, Visit & Consent
 * - Real-time Duplicate Detection (by ID document, phone, or name)
 * - Bi-directional Age & DOB calculation
 * - Dynamic Doctors & Departments integration
 * - Barcode & QR Code Identification Slip generation
 * - Immediate Appointment Booking & OPD Token linking
 * - Full hospital and branch scoping with audit logging
 */

import { useState, useEffect, useMemo } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Printer,
  Calendar,
  Eye,
  EyeOff,
  X,
  Shield,
  Phone,
  MapPin,
  Heart,
  User,
  Search,
  RotateCcw,
  Copy,
  Check,
  Building2,
  Clock,
  FileText,
  UserCheck,
  Stethoscope,
} from 'lucide-react';
import { receptionService } from '../../../services/reception.service';
import { QRCodeGraphic, BarcodeGraphic } from './PatientCardCodeGraphics';
import './PatientRegistrationTab.css';

const INITIAL_FORM = {
  // Step 1: Personal & Contact
  firstName: '',
  middleName: '',
  lastName: '',
  dateOfBirth: '',
  ageYears: '',
  gender: 'male',
  bloodGroup: 'Unknown',
  phone: '',
  alternatePhone: '',
  email: '',
  streetAddress: '',
  addressLine2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'United States',

  // Step 2: Emergency Contact & Identification
  emergencyName: '',
  emergencyRelation: 'Spouse',
  emergencyPhone: '',
  emergencyAlternatePhone: '',
  identificationType: 'National ID',
  identificationNumber: '',

  // Step 3: Medical Information & Insurance
  allergies: '',
  existingConditions: '',
  currentMedications: '',
  medicalNotes: '',
  hasInsurance: false,
  insuranceProvider: '',
  policyNumber: '',
  memberId: '',
  policyHolder: '',
  policyRelationship: 'Self',
  coverageDetails: 'Standard Comprehensive Inpatient & Outpatient',
  insuranceExpiry: '',

  // Step 4: Visit Type & Consent
  registrationType: 'New Patient Registration',
  department: 'General Medicine',
  doctorId: '',
  doctorName: '',
  visitNotes: '',
  bookInitialAppointment: false,
  generateInitialToken: false,
  password: '',

  // Consent Checkboxes
  dataAccuracyConfirmed: false,
  dataStorageConsent: false,
  communicationConsent: false,

  // Duplicate Override
  confirmDuplicate: false,
};

const COMMON_ALLERGIES = [
  'Penicillin',
  'Sulfa Drugs',
  'Aspirin',
  'Peanuts',
  'Latex',
  'Iodine Contrast',
  'Shellfish',
  'None Known',
];

const COMMON_CONDITIONS = [
  'Hypertension',
  'Type 2 Diabetes',
  'Asthma',
  'Coronary Artery Disease',
  'Thyroid Disorder',
  'COPD',
  'None',
];

export default function PatientRegistrationTab({
  user,
  onNavigateTab,
  onSelectPatient,
  onOpenBookAppointment,
}) {
  const [form, setForm] = useState(INITIAL_FORM);
  const [currentStep, setCurrentStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [registeredPatient, setRegisteredPatient] = useState(null);
  const [copiedField, setCopiedField] = useState('');
  const [maskIdNumber, setMaskIdNumber] = useState(true);
  const [showResetConfirm, setShowResetConfirm] = useState(false);

  // Doctors & Departments Master Data
  const [doctorsList, setDoctorsList] = useState([]);
  const [departmentsList, setDepartmentsList] = useState([]);

  // Duplicate Detection State
  const [duplicateMatches, setDuplicateMatches] = useState([]);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);
  const [duplicateConflictModal, setDuplicateConflictModal] = useState(null);

  // Determine current active shift
  const currentShift = useMemo(() => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 14) return 'Morning Shift (06:00 - 14:00)';
    if (hour >= 14 && hour < 22) return 'Evening Shift (14:00 - 22:00)';
    return 'Night Shift (22:00 - 06:00)';
  }, []);

  // Track if form is modified
  const isDirty = useMemo(() => {
    return Boolean(
      form.firstName ||
      form.lastName ||
      form.phone ||
      form.streetAddress ||
      form.emergencyName
    );
  }, [form.firstName, form.lastName, form.phone, form.streetAddress, form.emergencyName]);

  // Load doctors & departments on mount
  useEffect(() => {
    let isMounted = true;
    async function loadMasterData() {
      try {
        const [docRes, deptRes] = await Promise.allSettled([
          receptionService.getDoctors(),
          receptionService.getDepartments(),
        ]);

        if (isMounted && docRes.status === 'fulfilled') {
          const docs = docRes.value?.data?.doctors || docRes.value?.doctors || [];
          setDoctorsList(docs);
        }
        if (isMounted && deptRes.status === 'fulfilled') {
          const depts = deptRes.value?.data?.departments || deptRes.value?.departments || [];
          setDepartmentsList(depts);
        }
      } catch (err) {
        console.warn('Could not load doctors/departments master data:', err);
      }
    }
    loadMasterData();
    return () => {
      isMounted = false;
    };
  }, []);

  // Filter doctors by selected department
  const filteredDoctors = useMemo(() => {
    if (!form.department) return doctorsList;
    return doctorsList.filter(
      (d) =>
        d.department &&
        d.department.toLowerCase() === form.department.toLowerCase()
    );
  }, [doctorsList, form.department]);

  // Handle standard input change
  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    const val = type === 'checkbox' ? checked : value;

    setForm((prev) => {
      const updated = { ...prev, [name]: val };

      // Bi-directional DOB -> Age calculation
      if (name === 'dateOfBirth' && val) {
        const dob = new Date(val);
        if (!isNaN(dob.getTime())) {
          const diffMs = Date.now() - dob.getTime();
          const ageDate = new Date(diffMs);
          const calculatedYears = Math.abs(ageDate.getUTCFullYear() - 1970);
          updated.ageYears = String(calculatedYears);
        }
      }

      // Bi-directional Age -> estimated DOB calculation
      if (name === 'ageYears' && val && !prev.dateOfBirth) {
        const years = parseInt(val, 10);
        if (!isNaN(years) && years >= 0 && years <= 125) {
          const estYear = new Date().getFullYear() - years;
          updated.dateOfBirth = `${estYear}-01-01`;
        }
      }

      // Department change updates doctor selection
      if (name === 'department') {
        updated.doctorId = '';
        updated.doctorName = '';
      }

      // Doctor selection updates doctorName
      if (name === 'doctorId') {
        const found = doctorsList.find((d) => String(d.id || d._id) === String(val));
        if (found) {
          updated.doctorName = `Dr. ${found.firstName} ${found.lastName}`;
        }
      }

      return updated;
    });

    // Clear field-specific error
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }));
    }
    setError('');
  };

  // Quick chip click handlers
  const handleToggleAllergyChip = (allergy) => {
    setForm((prev) => {
      let current = prev.allergies ? prev.allergies.split(',').map((s) => s.trim()).filter(Boolean) : [];
      if (allergy === 'None Known') {
        current = ['None Known'];
      } else {
        current = current.filter((a) => a !== 'None Known');
        if (current.includes(allergy)) {
          current = current.filter((a) => a !== allergy);
        } else {
          current.push(allergy);
        }
      }
      return { ...prev, allergies: current.join(', ') };
    });
  };

  const handleToggleConditionChip = (condition) => {
    setForm((prev) => {
      let current = prev.existingConditions ? prev.existingConditions.split(',').map((s) => s.trim()).filter(Boolean) : [];
      if (condition === 'None') {
        current = ['None'];
      } else {
        current = current.filter((c) => c !== 'None');
        if (current.includes(condition)) {
          current = current.filter((c) => c !== condition);
        } else {
          current.push(condition);
        }
      }
      return { ...prev, existingConditions: current.join(', ') };
    });
  };

  // Perform pre-flight duplicate search
  const triggerDuplicateCheck = async () => {
    const hasCriteria =
      form.phone.trim().length >= 7 ||
      form.identificationNumber.trim().length >= 4 ||
      (form.firstName.trim() && form.dateOfBirth);

    if (!hasCriteria) return;

    setCheckingDuplicate(true);
    try {
      const res = await receptionService.checkDuplicatePatient({
        phone: form.phone.trim(),
        identificationNumber: form.identificationNumber.trim(),
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        dateOfBirth: form.dateOfBirth,
      });

      const payload = res.data || res;
      if (payload?.hasMatch && Array.isArray(payload?.matches)) {
        setDuplicateMatches(payload.matches);
      } else {
        setDuplicateMatches([]);
      }
    } catch (err) {
      console.warn('Duplicate check request error:', err);
    } finally {
      setCheckingDuplicate(false);
    }
  };

  // Step 1 validation
  const validateStep1 = () => {
    const errors = {};
    if (!form.firstName.trim()) errors.firstName = 'First name is required.';
    if (!form.dateOfBirth) errors.dateOfBirth = 'Date of birth is required.';
    else {
      const dob = new Date(form.dateOfBirth);
      if (dob > new Date()) errors.dateOfBirth = 'Date of birth cannot be in the future.';
    }
    if (!form.phone.trim()) errors.phone = 'Primary mobile number is required.';
    else if (form.phone.trim().replace(/[^0-9]/g, '').length < 7) {
      errors.phone = 'Please enter a valid mobile number with at least 7 digits.';
    }
    if (form.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      errors.email = 'Please enter a valid email address (or leave empty).';
    }
    if (!form.streetAddress.trim()) errors.streetAddress = 'Street address is required.';
    if (!form.city.trim()) errors.city = 'City is required.';
    if (!form.state.trim()) errors.state = 'State / Province is required.';
    if (!form.postalCode.trim()) errors.postalCode = 'Postal code is required.';

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Step 2 validation
  const validateStep2 = () => {
    const errors = {};
    if (!form.emergencyName.trim()) errors.emergencyName = 'Emergency contact name is required.';
    if (!form.emergencyPhone.trim()) errors.emergencyPhone = 'Emergency contact phone number is required.';
    else if (form.emergencyPhone.trim().replace(/[^0-9]/g, '').length < 7) {
      errors.emergencyPhone = 'Please enter a valid emergency phone number.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Step 3 validation
  const validateStep3 = () => {
    const errors = {};
    if (form.hasInsurance) {
      if (!form.insuranceProvider.trim()) errors.insuranceProvider = 'Insurance provider name is required.';
      if (!form.policyNumber.trim()) errors.policyNumber = 'Policy / Member ID number is required.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Step 4 validation
  const validateStep4 = () => {
    const errors = {};
    if (!form.dataAccuracyConfirmed) {
      errors.dataAccuracyConfirmed = 'Please confirm that the demographic information is accurate.';
    }
    if (!form.dataStorageConsent) {
      errors.dataStorageConsent = 'Patient or guardian consent is required for record creation.';
    }
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNextStep = () => {
    if (currentStep === 1 && !validateStep1()) return;
    if (currentStep === 2 && !validateStep2()) return;
    if (currentStep === 3 && !validateStep3()) return;

    if (currentStep < 4) {
      setCurrentStep((prev) => prev + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevStep = () => {
    if (currentStep > 1) {
      setCurrentStep((prev) => prev - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();

    // Validate all steps
    if (!validateStep1()) {
      setCurrentStep(1);
      setError('Please resolve required fields in Step 1 before submitting.');
      return;
    }
    if (!validateStep2()) {
      setCurrentStep(2);
      setError('Please resolve required fields in Step 2 before submitting.');
      return;
    }
    if (!validateStep3()) {
      setCurrentStep(3);
      setError('Please resolve required insurance fields in Step 3.');
      return;
    }
    if (!validateStep4()) {
      setCurrentStep(4);
      setError('Please confirm patient consent and data accuracy in Step 4.');
      return;
    }

    setSubmitting(true);
    setError('');

    try {
      const payload = {
        firstName: form.firstName.trim(),
        middleName: form.middleName.trim(),
        lastName: form.lastName.trim(),
        dateOfBirth: form.dateOfBirth || null,
        gender: form.gender,
        bloodGroup: form.bloodGroup,
        phone: form.phone.trim(),
        alternatePhone: form.alternatePhone.trim(),
        email: form.email.trim() || undefined,
        password: form.password ? form.password.trim() : undefined,
        governmentId: form.identificationNumber.trim(),
        identification: {
          type: form.identificationType,
          number: form.identificationNumber.trim(),
        },
        address: {
          street: form.streetAddress.trim(),
          line2: form.addressLine2.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          postalCode: form.postalCode.trim(),
          country: form.country.trim(),
        },
        emergencyContact: {
          name: form.emergencyName.trim(),
          relationship: form.emergencyRelation.trim(),
          phone: form.emergencyPhone.trim(),
          alternatePhone: form.emergencyAlternatePhone.trim(),
        },
        allergies: form.allergies ? form.allergies.split(',').map((s) => s.trim()).filter(Boolean) : [],
        medicalHistory: {
          chronicConditions: form.existingConditions ? form.existingConditions.split(',').map((s) => s.trim()).filter(Boolean) : [],
          currentMedications: form.currentMedications.trim(),
          previousHistory: '',
          notes: form.medicalNotes.trim(),
        },
        insurance: form.hasInsurance
          ? {
              provider: form.insuranceProvider.trim(),
              policyNumber: form.policyNumber.trim(),
              memberId: form.memberId.trim(),
              policyHolderName: form.policyHolder.trim(),
              relationship: form.policyRelationship.trim(),
              coverageDetails: form.coverageDetails.trim(),
              validityDate: form.insuranceExpiry || null,
            }
          : {},
        visitInfo: {
          visitType: form.registrationType,
          department: form.department,
          doctorId: form.doctorId || null,
          doctorName: form.doctorName,
          notes: form.visitNotes.trim(),
        },
        consent: {
          dataAccuracyConfirmed: form.dataAccuracyConfirmed,
          dataStorageConsent: form.dataStorageConsent,
          communicationConsent: form.communicationConsent,
        },
        confirmDuplicate: form.confirmDuplicate,
        bookInitialAppointment: form.bookInitialAppointment,
        generateInitialToken: form.generateInitialToken,
      };

      const res = await receptionService.createPatient(payload);
      const createdData = res.data || res;
      setRegisteredPatient(createdData);
      setForm(INITIAL_FORM);
      setCurrentStep(1);
      setDuplicateMatches([]);
    } catch (err) {
      console.error('Registration failed:', err);

      // Handle duplicate conflict (HTTP 409)
      if (err.status === 409 || err.response?.status === 409 || err.isDuplicate) {
        const dupData = err.response?.data || err;
        setDuplicateConflictModal(dupData);
        setError(dupData.message || 'Duplicate patient record detected in database.');
      } else {
        setError(err.message || err.response?.data?.message || 'Failed to register patient record.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopy = (text, fieldKey) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(''), 2000);
  };

  const handlePrintCard = () => {
    window.print();
  };

  const handleResetForm = () => {
    setForm(INITIAL_FORM);
    setFieldErrors({});
    setError('');
    setCurrentStep(1);
    setDuplicateMatches([]);
    setShowResetConfirm(false);
  };

  return (
    <div className="rec-container pr-wrapper">
      {/* ─── PAGE HEADER & CONTEXT CARD ──────────────────────── */}
      <div className="pr-header-card">
        <div className="pr-header-top">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.4rem' }}>
              <button
                type="button"
                onClick={() => onNavigateTab('patients')}
                className="btn btn--outline btn--sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <ArrowLeft size={14} />
                <span>Patients Directory</span>
              </button>
              <div className="pr-context-pill">
                <Building2 size={13} />
                <span>{user?.hospitalName || 'City Central Hospital'} • {user?.hospitalBranch || 'Main Wing - Reception'}</span>
              </div>
              <div className="pr-context-pill" style={{ background: '#f8fafc', borderColor: '#cbd5e1', color: '#475569' }}>
                <Clock size={13} />
                <span>{currentShift}</span>
              </div>
            </div>
            <h1 className="rec-page-title" style={{ fontSize: '1.75rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <UserCheck size={26} style={{ color: '#0891b2' }} />
              <span>Patient Registration</span>
            </h1>
            <p className="rec-page-subtitle">
              Enroll a new patient into the hospital master registry, generate permanent medical record ID, and initiate clinical workflows.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <button
              type="button"
              onClick={() => onNavigateTab('search-patient')}
              className="btn btn--outline btn--sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Search size={14} />
              <span>Search Existing Patient</span>
            </button>
            {isDirty && (
              <button
                type="button"
                onClick={() => setShowResetConfirm(true)}
                className="btn btn--outline btn--sm"
                style={{ color: '#ef4444', borderColor: '#fca5a5' }}
              >
                <RotateCcw size={14} />
                <span>Reset Form</span>
              </button>
            )}
          </div>
        </div>

        {/* ─── 4-STEP PROGRESS STEPPER ─────────────────────────── */}
        <div className="pr-stepper">
          <div
            className={`pr-step-tab ${currentStep === 1 ? 'active' : currentStep > 1 ? 'completed' : ''}`}
            onClick={() => setCurrentStep(1)}
          >
            <span className="pr-step-badge">{currentStep > 1 ? '✓' : '1'}</span>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Step 1</div>
              <div>Personal & Contact</div>
            </div>
          </div>

          <div
            className={`pr-step-tab ${currentStep === 2 ? 'active' : currentStep > 2 ? 'completed' : ''}`}
            onClick={() => {
              if (validateStep1()) setCurrentStep(2);
            }}
          >
            <span className="pr-step-badge">{currentStep > 2 ? '✓' : '2'}</span>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Step 2</div>
              <div>Emergency & ID</div>
            </div>
          </div>

          <div
            className={`pr-step-tab ${currentStep === 3 ? 'active' : currentStep > 3 ? 'completed' : ''}`}
            onClick={() => {
              if (validateStep1() && validateStep2()) setCurrentStep(3);
            }}
          >
            <span className="pr-step-badge">{currentStep > 3 ? '✓' : '3'}</span>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Step 3</div>
              <div>Medical & Insurance</div>
            </div>
          </div>

          <div
            className={`pr-step-tab ${currentStep === 4 ? 'active' : currentStep > 4 ? 'completed' : ''}`}
            onClick={() => {
              if (validateStep1() && validateStep2() && validateStep3()) setCurrentStep(4);
            }}
          >
            <span className="pr-step-badge">{currentStep > 4 ? '✓' : '4'}</span>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748b' }}>Step 4</div>
              <div>Visit & Consent</div>
            </div>
          </div>
        </div>
      </div>

      {/* ─── GENERAL ERROR BANNER ────────────────────────────── */}
      {error && (
        <div
          className="alert alert--danger"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            padding: '0.85rem 1.25rem',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '10px',
          }}
        >
          <AlertCircle size={18} style={{ flexShrink: 0 }} />
          <span style={{ fontSize: '0.875rem', fontWeight: 500 }}>{error}</span>
        </div>
      )}

      {/* ─── LIVE DUPLICATE MATCHES BANNER ────────────────────── */}
      {duplicateMatches.length > 0 && (
        <div className="pr-duplicate-banner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.875rem' }}>
              <AlertTriangle size={18} style={{ color: '#d97706' }} />
              <span>Potential Existing Patient Record(s) Detected ({duplicateMatches.length})</span>
            </div>
            <button
              type="button"
              onClick={() => setDuplicateMatches([])}
              style={{ background: 'none', border: 'none', color: '#92400e', cursor: 'pointer' }}
            >
              <X size={16} />
            </button>
          </div>
          <p style={{ fontSize: '0.8rem', margin: '0.35rem 0 0.5rem 0', color: '#78350f' }}>
            A patient with matching mobile number, name, or identification document already exists. Verify before proceeding to prevent accidental duplicates.
          </p>

          <div className="pr-duplicate-match-grid">
            {duplicateMatches.map((m) => (
              <div key={m.id} className="pr-duplicate-match-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ color: '#0f172a' }}>{m.name}</strong>
                  <span style={{ background: '#0891b2', color: '#ffffff', padding: '0.1rem 0.4rem', borderRadius: '4px', fontSize: '0.72rem', fontWeight: 700 }}>
                    {m.patientId}
                  </span>
                </div>
                <div style={{ color: '#475569' }}>Phone: {m.phone}</div>
                <div style={{ color: '#475569' }}>
                  {m.identificationType}: {m.maskedId} • DOB: {m.dateOfBirth ? new Date(m.dateOfBirth).toLocaleDateString() : '—'}
                </div>
                <div style={{ color: '#d97706', fontSize: '0.75rem', fontWeight: 600 }}>
                  Reason: {m.matchReason}
                </div>
                <div style={{ marginTop: '0.4rem', display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      if (onSelectPatient) onSelectPatient(m.id);
                      else onNavigateTab('patients');
                    }}
                    className="btn btn--outline btn--sm"
                    style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                  >
                    View Record
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setForm((prev) => ({ ...prev, confirmDuplicate: true }));
                      setDuplicateMatches([]);
                    }}
                    className="btn btn--primary btn--sm"
                    style={{ fontSize: '0.75rem', padding: '0.2rem 0.5rem' }}
                  >
                    Confirm Different Patient
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ─── REGISTRATION MULTI-STEP FORM ────────────────────── */}
      <form onSubmit={handleSubmit} noValidate style={{ position: 'relative', paddingBottom: '6rem' }}>
        {/* ========================================================
            STEP 1: PERSONAL & CONTACT INFORMATION
           ======================================================== */}
        {currentStep === 1 && (
          <div className="rec-card" style={{ animation: 'fadeIn 0.25s ease' }}>
            <div className="rec-card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 className="rec-card-title">
                <User size={18} style={{ color: '#0891b2' }} />
                <span>Step 1: Personal & Residential Information</span>
              </h2>
              <span style={{ fontSize: '0.78rem', color: '#64748b' }}>Fields marked with * are required</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Row 1: Name Fields */}
              <div className="rec-form-grid-3">
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    First Name <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    name="firstName"
                    placeholder="e.g. John"
                    value={form.firstName}
                    onChange={handleChange}
                    onBlur={triggerDuplicateCheck}
                    className="form-input"
                    style={fieldErrors.firstName ? { borderColor: '#ef4444' } : {}}
                  />
                  {fieldErrors.firstName && (
                    <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                      {fieldErrors.firstName}
                    </span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Middle Name (Optional)</label>
                  <input
                    type="text"
                    name="middleName"
                    placeholder="e.g. Robert"
                    value={form.middleName}
                    onChange={handleChange}
                    className="form-input"
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Last Name</label>
                  <input
                    type="text"
                    name="lastName"
                    placeholder="e.g. Smith"
                    value={form.lastName}
                    onChange={handleChange}
                    onBlur={triggerDuplicateCheck}
                    className="form-input"
                  />
                </div>
              </div>

              {/* Row 2: DOB, Age, Gender, Blood Group */}
              <div className="rec-form-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    Date of Birth <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="date"
                    required
                    name="dateOfBirth"
                    max={new Date().toISOString().split('T')[0]}
                    value={form.dateOfBirth}
                    onChange={handleChange}
                    onBlur={triggerDuplicateCheck}
                    className="form-input"
                    style={fieldErrors.dateOfBirth ? { borderColor: '#ef4444' } : {}}
                  />
                  {fieldErrors.dateOfBirth && (
                    <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                      {fieldErrors.dateOfBirth}
                    </span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Calculated Age</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <input
                      type="number"
                      min="0"
                      max="125"
                      name="ageYears"
                      placeholder="e.g. 34"
                      value={form.ageYears}
                      onChange={handleChange}
                      className="form-input"
                    />
                    <span style={{ fontSize: '0.8rem', color: '#64748b' }}>yrs</span>
                  </div>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    Gender <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select name="gender" value={form.gender} onChange={handleChange} className="form-input">
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                    <option value="prefer_not_to_say">Prefer not to say</option>
                  </select>
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Blood Group</label>
                  <select name="bloodGroup" value={form.bloodGroup} onChange={handleChange} className="form-input">
                    <option value="Unknown">Unknown / Not Tested</option>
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

              {/* Row 3: Contacts */}
              <div className="rec-form-grid-3">
                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">
                    Primary Mobile Number <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    name="phone"
                    placeholder="+1 (555) 000-0000"
                    value={form.phone}
                    onChange={handleChange}
                    onBlur={triggerDuplicateCheck}
                    className="form-input"
                    style={fieldErrors.phone ? { borderColor: '#ef4444' } : {}}
                  />
                  {fieldErrors.phone && (
                    <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                      {fieldErrors.phone}
                    </span>
                  )}
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Alternate Phone (Optional)</label>
                  <input
                    type="tel"
                    name="alternatePhone"
                    placeholder="+1 (555) 111-2222"
                    value={form.alternatePhone}
                    onChange={handleChange}
                    className="form-input"
                  />
                </div>

                <div className="form-group" style={{ margin: 0 }}>
                  <label className="form-label">Email Address (Optional)</label>
                  <input
                    type="email"
                    name="email"
                    placeholder="patient@example.com (or leave blank)"
                    value={form.email}
                    onChange={handleChange}
                    className="form-input"
                    style={fieldErrors.email ? { borderColor: '#ef4444' } : {}}
                  />
                  {fieldErrors.email ? (
                    <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                      {fieldErrors.email}
                    </span>
                  ) : (
                    <span style={{ fontSize: '0.72rem', color: '#64748b', marginTop: '0.2rem', display: 'block' }}>
                      If blank, a secure walk-in portal credential will be auto-generated.
                    </span>
                  )}
                </div>
              </div>

              {/* Row 4: Residential Address */}
              <div style={{ background: 'var(--bg-surface, #f8fafc)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                  <MapPin size={15} style={{ color: '#0891b2' }} />
                  <span>Residential Address</span>
                </div>

                <div className="rec-form-grid-3" style={{ marginBottom: '0.75rem' }}>
                  <div className="form-group" style={{ margin: 0, gridColumn: 'span 2' }}>
                    <label className="form-label">
                      Address Line 1 (Street Address) <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      name="streetAddress"
                      placeholder="e.g. 742 Evergreen Terrace"
                      value={form.streetAddress}
                      onChange={handleChange}
                      className="form-input"
                      style={fieldErrors.streetAddress ? { borderColor: '#ef4444' } : {}}
                    />
                    {fieldErrors.streetAddress && (
                      <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                        {fieldErrors.streetAddress}
                      </span>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Address Line 2 (Apt / Suite / Landmark)</label>
                    <input
                      type="text"
                      name="addressLine2"
                      placeholder="Apt 4B"
                      value={form.addressLine2}
                      onChange={handleChange}
                      className="form-input"
                    />
                  </div>
                </div>

                <div className="rec-form-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">
                      City <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      name="city"
                      placeholder="Springfield"
                      value={form.city}
                      onChange={handleChange}
                      className="form-input"
                      style={fieldErrors.city ? { borderColor: '#ef4444' } : {}}
                    />
                    {fieldErrors.city && (
                      <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                        {fieldErrors.city}
                      </span>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">
                      State / Province <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      name="state"
                      placeholder="Illinois"
                      value={form.state}
                      onChange={handleChange}
                      className="form-input"
                      style={fieldErrors.state ? { borderColor: '#ef4444' } : {}}
                    />
                    {fieldErrors.state && (
                      <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                        {fieldErrors.state}
                      </span>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">
                      Postal Code <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      name="postalCode"
                      placeholder="62704"
                      value={form.postalCode}
                      onChange={handleChange}
                      className="form-input"
                      style={fieldErrors.postalCode ? { borderColor: '#ef4444' } : {}}
                    />
                    {fieldErrors.postalCode && (
                      <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                        {fieldErrors.postalCode}
                      </span>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Country</label>
                    <input
                      type="text"
                      name="country"
                      value={form.country}
                      onChange={handleChange}
                      className="form-input"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            STEP 2: EMERGENCY CONTACT & IDENTIFICATION
           ======================================================== */}
        {currentStep === 2 && (
          <div className="rec-card" style={{ animation: 'fadeIn 0.25s ease' }}>
            <div className="rec-card-header">
              <h2 className="rec-card-title">
                <Phone size={18} style={{ color: '#0891b2' }} />
                <span>Step 2: Emergency Contact & Identification Documents</span>
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {/* Emergency Contact Sub-section */}
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <span>Primary Emergency Contact</span>
                  <span style={{ fontSize: '0.75rem', fontWeight: 500, color: '#64748b' }}>(Next of Kin / Designated Guardian)</span>
                </h3>

                <div className="rec-form-grid-4" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">
                      Contact Name <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      name="emergencyName"
                      placeholder="e.g. Sarah Smith"
                      value={form.emergencyName}
                      onChange={handleChange}
                      className="form-input"
                      style={fieldErrors.emergencyName ? { borderColor: '#ef4444' } : {}}
                    />
                    {fieldErrors.emergencyName && (
                      <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                        {fieldErrors.emergencyName}
                      </span>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Relationship</label>
                    <select
                      name="emergencyRelation"
                      value={form.emergencyRelation}
                      onChange={handleChange}
                      className="form-input"
                    >
                      <option value="Spouse">Spouse</option>
                      <option value="Parent">Parent</option>
                      <option value="Child">Child / Dependent</option>
                      <option value="Sibling">Sibling</option>
                      <option value="Guardian">Legal Guardian</option>
                      <option value="Friend">Friend / Caregiver</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">
                      Contact Number <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="tel"
                      required
                      name="emergencyPhone"
                      placeholder="+1 (555) 999-8888"
                      value={form.emergencyPhone}
                      onChange={handleChange}
                      className="form-input"
                      style={fieldErrors.emergencyPhone ? { borderColor: '#ef4444' } : {}}
                    />
                    {fieldErrors.emergencyPhone && (
                      <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                        {fieldErrors.emergencyPhone}
                      </span>
                    )}
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Alternate Number (Optional)</label>
                    <input
                      type="tel"
                      name="emergencyAlternatePhone"
                      placeholder="+1 (555) 888-7777"
                      value={form.emergencyAlternatePhone}
                      onChange={handleChange}
                      className="form-input"
                    />
                  </div>
                </div>
              </div>

              {/* Identification Sub-section */}
              <div style={{ background: 'var(--bg-surface, #f8fafc)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                    <Shield size={16} style={{ color: '#0891b2' }} />
                    <span>Government & Legal Identification</span>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Sensitive numbers are stored securely and masked in public views.
                  </span>
                </div>

                <div className="rec-form-grid-3">
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Identification Document Type</label>
                    <select
                      name="identificationType"
                      value={form.identificationType}
                      onChange={handleChange}
                      className="form-input"
                    >
                      <option value="National ID">National Identity Card / Civil ID</option>
                      <option value="Passport">Passport</option>
                      <option value="Driver's License">Driver's License</option>
                      <option value="Social Security Number">Social Security Number (SSN)</option>
                      <option value="Voter ID">Voter Identification Card</option>
                      <option value="State Health ID">State / National Health ID</option>
                      <option value="Other">Other Government ID</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ margin: 0, position: 'relative' }}>
                    <label className="form-label">Identification Number</label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type={maskIdNumber ? 'password' : 'text'}
                        name="identificationNumber"
                        placeholder="e.g. DL-9820-X or National ID"
                        value={form.identificationNumber}
                        onChange={handleChange}
                        onBlur={triggerDuplicateCheck}
                        className="form-input"
                        style={{ paddingRight: '2.5rem' }}
                      />
                      <button
                        type="button"
                        onClick={() => setMaskIdNumber(!maskIdNumber)}
                        style={{
                          position: 'absolute',
                          right: '8px',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          background: 'none',
                          border: 'none',
                          color: '#64748b',
                          cursor: 'pointer',
                        }}
                        title={maskIdNumber ? 'Show ID number' : 'Hide ID number'}
                      >
                        {maskIdNumber ? <Eye size={16} /> : <EyeOff size={16} />}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                    <button
                      type="button"
                      disabled={checkingDuplicate}
                      onClick={triggerDuplicateCheck}
                      className="btn btn--outline"
                      style={{ width: '100%', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}
                    >
                      <Search size={14} />
                      <span>{checkingDuplicate ? 'Scanning Registry...' : 'Verify Duplicate ID'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            STEP 3: MEDICAL INFORMATION & INSURANCE
           ======================================================== */}
        {currentStep === 3 && (
          <div className="rec-card" style={{ animation: 'fadeIn 0.25s ease' }}>
            <div className="rec-card-header">
              <h2 className="rec-card-title">
                <Heart size={18} style={{ color: '#0891b2' }} />
                <span>Step 3: Medical Information, Allergies & Insurance</span>
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {/* Allergies & Conditions */}
              <div>
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Known Allergies (Food, Drug, Environmental)</label>
                  <input
                    type="text"
                    name="allergies"
                    placeholder="e.g. Penicillin, Peanuts, Latex"
                    value={form.allergies}
                    onChange={handleChange}
                    className="form-input"
                  />
                  <div className="pr-chip-group">
                    <span style={{ fontSize: '0.72rem', color: '#64748b', alignSelf: 'center', marginRight: '0.25rem' }}>Quick select:</span>
                    {COMMON_ALLERGIES.map((item) => {
                      const isSelected = form.allergies.toLowerCase().includes(item.toLowerCase());
                      return (
                        <span
                          key={item}
                          className={`pr-chip ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleToggleAllergyChip(item)}
                        >
                          {isSelected ? '✓ ' : '+ '}
                          {item}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Existing Chronic Conditions</label>
                  <input
                    type="text"
                    name="existingConditions"
                    placeholder="e.g. Hypertension, Type 2 Diabetes"
                    value={form.existingConditions}
                    onChange={handleChange}
                    className="form-input"
                  />
                  <div className="pr-chip-group">
                    <span style={{ fontSize: '0.72rem', color: '#64748b', alignSelf: 'center', marginRight: '0.25rem' }}>Quick select:</span>
                    {COMMON_CONDITIONS.map((cond) => {
                      const isSelected = form.existingConditions.toLowerCase().includes(cond.toLowerCase());
                      return (
                        <span
                          key={cond}
                          className={`pr-chip ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleToggleConditionChip(cond)}
                        >
                          {isSelected ? '✓ ' : '+ '}
                          {cond}
                        </span>
                      );
                    })}
                  </div>
                </div>

                <div className="rec-form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Current Medications</label>
                    <textarea
                      rows={2}
                      name="currentMedications"
                      placeholder="e.g. Metformin 500mg, Lisinopril 10mg..."
                      value={form.currentMedications}
                      onChange={handleChange}
                      className="form-input"
                      style={{ height: 'auto' }}
                    />
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Front-Desk Observations / Notes</label>
                    <textarea
                      rows={2}
                      name="medicalNotes"
                      placeholder="Special assistance requirements (wheelchair, translator), previous surgeries..."
                      value={form.medicalNotes}
                      onChange={handleChange}
                      className="form-input"
                      style={{ height: 'auto' }}
                    />
                  </div>
                </div>
              </div>

              {/* Insurance Sub-section */}
              <div style={{ background: 'var(--bg-surface, #f8fafc)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', cursor: 'pointer', margin: 0 }}>
                    <input
                      type="checkbox"
                      name="hasInsurance"
                      checked={form.hasInsurance}
                      onChange={handleChange}
                      style={{ width: '18px', height: '18px', accentColor: '#0891b2' }}
                    />
                    <strong style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>
                      Patient has Health Insurance / Corporate Coverage
                    </strong>
                  </label>
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    (Optional — self-pay patients can proceed without insurance)
                  </span>
                </div>

                {form.hasInsurance && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid #e2e8f0' }}>
                    <div className="rec-form-grid-3">
                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">
                          Insurance Provider <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                          type="text"
                          required
                          name="insuranceProvider"
                          placeholder="e.g. BlueCross BlueShield, Aetna, Cigna"
                          value={form.insuranceProvider}
                          onChange={handleChange}
                          className="form-input"
                          style={fieldErrors.insuranceProvider ? { borderColor: '#ef4444' } : {}}
                        />
                        {fieldErrors.insuranceProvider && (
                          <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                            {fieldErrors.insuranceProvider}
                          </span>
                        )}
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">
                          Policy / Plan Number <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                          type="text"
                          required
                          name="policyNumber"
                          placeholder="e.g. POL-99201948"
                          value={form.policyNumber}
                          onChange={handleChange}
                          className="form-input"
                          style={fieldErrors.policyNumber ? { borderColor: '#ef4444' } : {}}
                        />
                        {fieldErrors.policyNumber && (
                          <span style={{ color: '#ef4444', fontSize: '0.78rem', marginTop: '0.25rem', display: 'block' }}>
                            {fieldErrors.policyNumber}
                          </span>
                        )}
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">Member / Beneficiary ID</label>
                        <input
                          type="text"
                          name="memberId"
                          placeholder="e.g. MEM-001239"
                          value={form.memberId}
                          onChange={handleChange}
                          className="form-input"
                        />
                      </div>
                    </div>

                    <div className="rec-form-grid-3">
                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">Primary Policy Holder</label>
                        <input
                          type="text"
                          name="policyHolder"
                          placeholder="e.g. Self or Primary Insured Name"
                          value={form.policyHolder}
                          onChange={handleChange}
                          className="form-input"
                        />
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">Relationship to Policy Holder</label>
                        <select
                          name="policyRelationship"
                          value={form.policyRelationship}
                          onChange={handleChange}
                          className="form-input"
                        >
                          <option value="Self">Self</option>
                          <option value="Spouse">Spouse</option>
                          <option value="Child">Child</option>
                          <option value="Parent">Parent</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>

                      <div className="form-group" style={{ margin: 0 }}>
                        <label className="form-label">Policy Expiration Date</label>
                        <input
                          type="date"
                          name="insuranceExpiry"
                          value={form.insuranceExpiry}
                          onChange={handleChange}
                          className="form-input"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================
            STEP 4: VISIT TYPE & CONSENT
           ======================================================== */}
        {currentStep === 4 && (
          <div className="rec-card" style={{ animation: 'fadeIn 0.25s ease' }}>
            <div className="rec-card-header">
              <h2 className="rec-card-title">
                <Stethoscope size={18} style={{ color: '#0891b2' }} />
                <span>Step 4: Visit Classification & Privacy Consent</span>
              </h2>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {/* Visit Information */}
              <div>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
                  Visit Type & Clinical Routing
                </h3>

                <div className="rec-form-grid-3">
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Registration & Visit Classification</label>
                    <select
                      name="registrationType"
                      value={form.registrationType}
                      onChange={handleChange}
                      className="form-input"
                    >
                      <option value="New Patient Registration">New Patient Master Registration</option>
                      <option value="Walk-in Consultation">Immediate Walk-in Consultation</option>
                      <option value="Appointment-linked Visit">Appointment-linked Visit</option>
                      <option value="OPD Desk Registration">OPD Queue Registration</option>
                      <option value="Emergency / Priority Walk-in">Emergency / Priority Walk-in</option>
                    </select>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Target Department</label>
                    <select
                      name="department"
                      value={form.department}
                      onChange={handleChange}
                      className="form-input"
                    >
                      {departmentsList && departmentsList.length > 0 ? (
                        departmentsList.map((dept) => {
                          const dName = typeof dept === 'string' ? dept : (dept.name || dept.title || '');
                          return <option key={dName} value={dName}>{dName}</option>;
                        })
                      ) : (
                        <>
                          <option value="General Medicine">General Medicine</option>
                          <option value="Cardiology">Cardiology</option>
                          <option value="Neurology">Neurology</option>
                          <option value="Orthopedics">Orthopedics</option>
                          <option value="Pediatrics">Pediatrics</option>
                          <option value="Obstetrics & Gynecology">Obstetrics & Gynecology</option>
                          <option value="Dermatology">Dermatology</option>
                          <option value="Emergency Medicine">Emergency Medicine</option>
                          <option value="Radiology & Imaging">Radiology & Imaging</option>
                        </>
                      )}
                    </select>
                  </div>

                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Attending Physician (Optional)</label>
                    <select
                      name="doctorId"
                      value={form.doctorId}
                      onChange={handleChange}
                      className="form-input"
                    >
                      <option value="">Any Available Physician / On-Duty</option>
                      {filteredDoctors.map((doc) => (
                        <option key={doc.id || doc._id} value={doc.id || doc._id}>
                          Dr. {doc.firstName} {doc.lastName} ({doc.specialization || doc.department})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Immediate Linked Actions */}
                <div style={{ marginTop: '1rem', display: 'flex', flexWrap: 'wrap', gap: '1.25rem' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="checkbox"
                      name="bookInitialAppointment"
                      checked={form.bookInitialAppointment}
                      onChange={handleChange}
                      style={{ width: '16px', height: '16px', accentColor: '#0891b2' }}
                    />
                    <span>Book initial consultation appointment for today</span>
                  </label>

                  <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem' }}>
                    <input
                      type="checkbox"
                      name="generateInitialToken"
                      checked={form.generateInitialToken}
                      onChange={handleChange}
                      style={{ width: '16px', height: '16px', accentColor: '#0891b2' }}
                    />
                    <span>Issue live OPD queue token immediately</span>
                  </label>
                </div>
              </div>

              {/* Portal Credentials Option */}
              <div style={{ background: 'var(--bg-surface, #f8fafc)', padding: '1rem 1.25rem', borderRadius: '10px', border: '1px solid var(--border-color, #e2e8f0)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                  <Shield size={16} style={{ color: '#0891b2' }} />
                  <span>Patient Portal Access Password</span>
                </div>
                <div className="rec-form-grid-2" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
                  <div className="form-group" style={{ margin: 0 }}>
                    <label className="form-label">Initial Temporary Password (Optional)</label>
                    <input
                      type="text"
                      name="password"
                      placeholder="Default: PatientDefault123!"
                      value={form.password}
                      onChange={handleChange}
                      className="form-input"
                    />
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', fontSize: '0.78rem', color: '#64748b' }}>
                    The patient will receive these credentials to view their lab results, prescriptions, and invoices online.
                  </div>
                </div>
              </div>

              {/* Privacy, Data Storage, & Patient Consent */}
              <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '10px', border: '1px solid #cbd5e1' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, fontSize: '0.95rem', color: '#0f172a', marginBottom: '0.85rem' }}>
                  <FileText size={17} style={{ color: '#0891b2' }} />
                  <span>Compliance, Privacy & Patient Consent</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      name="dataAccuracyConfirmed"
                      checked={form.dataAccuracyConfirmed}
                      onChange={handleChange}
                      style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: '#0891b2' }}
                    />
                    <span style={{ fontSize: '0.85rem', color: '#334155' }}>
                      <strong>Demographic Accuracy Confirmation:</strong> I verify that the patient demographics, contact numbers, and identification details entered above have been verified with the patient or authorized attendant. <span style={{ color: '#ef4444' }}>*</span>
                    </span>
                  </label>
                  {fieldErrors.dataAccuracyConfirmed && (
                    <span style={{ color: '#ef4444', fontSize: '0.78rem', marginLeft: '2rem', display: 'block' }}>
                      {fieldErrors.dataAccuracyConfirmed}
                    </span>
                  )}

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      name="dataStorageConsent"
                      checked={form.dataStorageConsent}
                      onChange={handleChange}
                      style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: '#0891b2' }}
                    />
                    <span style={{ fontSize: '0.85rem', color: '#334155' }}>
                      <strong>Medical Records & Clinical Processing Consent:</strong> Patient / guardian grants consent for the hospital to establish a digital health record and process clinical data for medical care in accordance with applicable health privacy laws. <span style={{ color: '#ef4444' }}>*</span>
                    </span>
                  </label>
                  {fieldErrors.dataStorageConsent && (
                    <span style={{ color: '#ef4444', fontSize: '0.78rem', marginLeft: '2rem', display: 'block' }}>
                      {fieldErrors.dataStorageConsent}
                    </span>
                  )}

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      name="communicationConsent"
                      checked={form.communicationConsent}
                      onChange={handleChange}
                      style={{ width: '18px', height: '18px', marginTop: '2px', accentColor: '#0891b2' }}
                    />
                    <span style={{ fontSize: '0.85rem', color: '#334155' }}>
                      <strong>Communication Preferences:</strong> Patient agrees to receive automated SMS appointment reminders, prescription notifications, and emergency alerts.
                    </span>
                  </label>
                </div>

                <div style={{ marginTop: '0.85rem', fontSize: '0.75rem', color: '#64748b', borderTop: '1px dashed #cbd5e1', paddingTop: '0.65rem' }}>
                  Auditing: This registration will be permanently attributed to staff member: <strong>{user?.firstName} {user?.lastName} ({user?.email}) [{user?.roleName || 'RECEPTIONIST'}]</strong>.
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ─── STICKY BOTTOM ACTION BAR ───────────────────────── */}
        <div
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            background: 'rgba(255, 255, 255, 0.95)',
            backdropFilter: 'blur(10px)',
            borderTop: '1px solid #cbd5e1',
            padding: '1rem 2rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            zIndex: 40,
            boxShadow: '0 -4px 20px rgba(0, 0, 0, 0.08)',
          }}
        >
          <div>
            {currentStep > 1 && (
              <button
                type="button"
                onClick={handlePrevStep}
                className="btn btn--outline"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
              >
                <ArrowLeft size={15} />
                <span>Previous Step</span>
              </button>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <button
              type="button"
              onClick={() => onNavigateTab('patients')}
              className="btn btn--outline"
            >
              Cancel
            </button>

            {currentStep < 4 ? (
              <button
                type="button"
                onClick={handleNextStep}
                className="btn btn--primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', minWidth: '160px' }}
              >
                <span>Continue</span>
                <ArrowRight size={15} />
              </button>
            ) : (
              <button
                type="submit"
                disabled={submitting}
                className="btn btn--primary"
                style={{ minWidth: '220px', background: '#0891b2', borderColor: '#0891b2', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem' }}
              >
                {submitting ? (
                  <>
                    <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                    <span>Saving Patient Record...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    <span>Complete & Save Patient</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </form>

      {/* ─── RESET CONFIRMATION MODAL ───────────────────────── */}
      {showResetConfirm && (
        <div className="hms-modal-backdrop" onClick={() => setShowResetConfirm(false)}>
          <div className="hms-modal" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="hms-modal__icon" style={{ background: '#fef2f2', color: '#ef4444' }}>
              <RotateCcw size={28} />
            </div>
            <h3 className="hms-modal__title">Reset Registration Form?</h3>
            <p className="hms-modal__desc">
              All entered patient information will be cleared. This action cannot be undone.
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginTop: '1.25rem' }}>
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="btn btn--outline"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetForm}
                className="btn btn--primary"
                style={{ background: '#ef4444', borderColor: '#ef4444' }}
              >
                Yes, Clear Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── DUPLICATE CONFLICT POPUP MODAL (HTTP 409) ───────── */}
      {duplicateConflictModal && (
        <div className="hms-modal-backdrop" onClick={() => setDuplicateConflictModal(null)}>
          <div className="hms-modal" style={{ maxWidth: '520px' }} onClick={(e) => e.stopPropagation()}>
            <div className="hms-modal__icon" style={{ background: '#fffbeb', color: '#d97706' }}>
              <AlertTriangle size={32} />
            </div>
            <h3 className="hms-modal__title">Duplicate Patient Warning</h3>
            <p className="hms-modal__desc">
              {duplicateConflictModal.message || 'An existing patient record matching these credentials was found in the hospital registry.'}
            </p>

            {duplicateConflictModal.existingPatient && (
              <div style={{ background: 'var(--bg-surface)', border: '1px solid #fde68a', borderRadius: '8px', padding: '1rem', textAlign: 'left', marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <span style={{ color: '#64748b' }}>Existing Patient:</span>
                  <strong style={{ color: 'var(--text-primary)' }}>{duplicateConflictModal.existingPatient.name}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <span style={{ color: '#64748b' }}>Assigned Patient ID:</span>
                  <strong style={{ color: '#0891b2' }}>{duplicateConflictModal.existingPatient.patientId}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                  <span style={{ color: '#64748b' }}>Registered Mobile:</span>
                  <span>{duplicateConflictModal.existingPatient.phone}</span>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <button
                type="button"
                onClick={() => {
                  const pid = duplicateConflictModal.existingPatient?.id;
                  setDuplicateConflictModal(null);
                  if (pid && onSelectPatient) onSelectPatient(pid);
                  else onNavigateTab('patients');
                }}
                className="btn btn--outline"
              >
                Open Existing Patient
              </button>
              <button
                type="button"
                onClick={() => {
                  setDuplicateConflictModal(null);
                  setForm((prev) => ({ ...prev, confirmDuplicate: true }));
                  // Re-submit with override
                  setTimeout(() => {
                    handleSubmit();
                  }, 100);
                }}
                className="btn btn--primary"
                style={{ background: '#d97706', borderColor: '#d97706' }}
              >
                Confirm Distinct Person
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── SUCCESSFUL REGISTRATION & ID SLIP MODAL ─────────── */}
      {registeredPatient && (
        <div className="hms-modal-backdrop" onClick={() => setRegisteredPatient(null)}>
          <div
            className="hms-modal pr-patient-card-modal"
            style={{ maxWidth: '580px', maxHeight: '92vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="hms-modal__close-btn pr-no-print"
              onClick={() => setRegisteredPatient(null)}
            >
              <X size={16} />
            </button>

            <div className="hms-modal__icon pr-no-print" style={{ background: '#ecfdf5', color: '#059669' }}>
              <CheckCircle2 size={34} />
            </div>

            <h3 className="hms-modal__title pr-no-print">Patient Registered Successfully</h3>
            <p className="hms-modal__desc pr-no-print">
              Permanent hospital health record created and enrolled in the patient registry.
            </p>

            {/* Printable Identification Slip Card */}
            <div
              style={{
                background: '#ffffff',
                border: '2px solid #0891b2',
                borderRadius: '12px',
                padding: '1.25rem',
                textAlign: 'left',
                marginBottom: '1.25rem',
                boxShadow: '0 4px 12px rgba(8, 145, 178, 0.08)',
                color: '#0f172a',
              }}
            >
              {/* Slip Hospital Banner */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '0.85rem' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: '1rem', color: '#0891b2' }}>
                    {user?.hospitalName || 'CITY CENTRAL HOSPITAL'}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    PATIENT IDENTIFICATION & CLINICAL ROUTING SLIP
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <span
                    style={{
                      background: '#0891b2',
                      color: '#ffffff',
                      fontWeight: 800,
                      padding: '0.25rem 0.65rem',
                      borderRadius: '6px',
                      fontSize: '0.85rem',
                      display: 'inline-block',
                    }}
                  >
                    {registeredPatient.patientId}
                  </span>
                </div>
              </div>

              {/* Patient Core Demographics */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 110px', gap: '1rem', alignItems: 'center' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', fontSize: '0.82rem' }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Full Name: </span>
                    <strong style={{ fontSize: '0.95rem', color: '#0f172a' }}>{registeredPatient.name}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Gender & Blood: </span>
                    <strong>{registeredPatient.gender}</strong> • <strong>{registeredPatient.bloodGroup}</strong>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Date of Birth: </span>
                    <span>{registeredPatient.dateOfBirth ? new Date(registeredPatient.dateOfBirth).toLocaleDateString() : '—'}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Mobile Phone: </span>
                    <span>{registeredPatient.phone}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Registration Date: </span>
                    <span>{new Date(registeredPatient.registeredAt).toLocaleDateString()}</span>
                  </div>
                  <div>
                    <span style={{ color: '#64748b' }}>Facility / Branch: </span>
                    <span>{user?.hospitalBranch || 'MAIN-01'}</span>
                  </div>
                </div>

                {/* QR Code */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                  <QRCodeGraphic
                    text={registeredPatient.qrData || registeredPatient.patientId}
                    size={100}
                  />
                  <span style={{ fontSize: '0.68rem', color: '#64748b', marginTop: '0.2rem' }}>Scan to Verify</span>
                </div>
              </div>

              {/* Barcode Strip */}
              <div style={{ borderTop: '1px dashed #e2e8f0', marginTop: '0.85rem', paddingTop: '0.65rem', textAlign: 'center' }}>
                <BarcodeGraphic code={registeredPatient.patientId} width={220} height={42} />
              </div>
            </div>

            {/* Portal Credentials Banner */}
            {registeredPatient.credentials && (
              <div
                className="pr-no-print"
                style={{
                  background: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  borderRadius: '10px',
                  padding: '0.85rem 1rem',
                  textAlign: 'left',
                  marginBottom: '1.25rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#166534', fontWeight: 600, fontSize: '0.82rem', marginBottom: '0.45rem' }}>
                  <Shield size={15} />
                  <span>Patient Portal Access Credentials</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.35rem', fontSize: '0.82rem' }}>
                  <span style={{ color: '#15803d' }}>Portal Username:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <strong style={{ color: 'var(--text-primary)' }}>{registeredPatient.credentials.portalUsername}</strong>
                    <button
                      type="button"
                      onClick={() => handleCopy(registeredPatient.credentials.portalUsername, 'user')}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#15803d' }}
                      title="Copy Username"
                    >
                      {copiedField === 'user' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.82rem' }}>
                  <span style={{ color: '#15803d' }}>Initial Password:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-primary)', background: '#ffffff', padding: '0.15rem 0.45rem', borderRadius: '4px', border: '1px solid #dcfce7' }}>
                      {registeredPatient.credentials.temporaryPassword}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(registeredPatient.credentials.temporaryPassword, 'pass')}
                      style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#15803d' }}
                      title="Copy Password"
                    >
                      {copiedField === 'pass' ? <Check size={13} /> : <Copy size={13} />}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Modal Actions */}
            <div className="pr-no-print" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', marginBottom: '0.75rem' }}>
              <button
                type="button"
                onClick={() => {
                  const pid = registeredPatient.id;
                  setRegisteredPatient(null);
                  if (onSelectPatient) onSelectPatient(pid);
                  else onNavigateTab('patients');
                }}
                className="btn btn--outline btn--sm"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
              >
                <Eye size={14} />
                <span>View Full Profile</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const patientCopy = { ...registeredPatient };
                  setRegisteredPatient(null);
                  if (onOpenBookAppointment) onOpenBookAppointment(patientCopy);
                  else onNavigateTab('appointments');
                }}
                className="btn btn--primary btn--sm"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', background: '#0891b2', borderColor: '#0891b2' }}
              >
                <Calendar size={14} />
                <span>Book Appointment</span>
              </button>
            </div>

            <div className="pr-no-print" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
              <button
                type="button"
                onClick={handlePrintCard}
                className="btn btn--outline btn--sm"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
              >
                <Printer size={14} />
                <span>Print Identification Slip</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setRegisteredPatient(null);
                  setForm(INITIAL_FORM);
                  setCurrentStep(1);
                }}
                className="btn btn--outline btn--sm"
                style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem' }}
              >
                <UserCheck size={14} />
                <span>Register Another Patient</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
