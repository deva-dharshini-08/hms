/**
 * User Model
 * 
 * Central User schema for all system actors (Admins, Doctors, Nurses, Receptionists, Patients).
 * Includes authentication methods, role reference, password hashing, and token handling.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');
require('./Role');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const userSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      maxlength: [50, 'First name cannot exceed 50 characters'],
    },
    middleName: {
      type: String,
      trim: true,
      maxlength: [50, 'Middle name cannot exceed 50 characters'],
      default: '',
    },
    lastName: {
      type: String,
      trim: true,
      maxlength: [50, 'Last name cannot exceed 50 characters'],
      default: '',
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [
        /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/,
        'Please enter a valid email address',
      ],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // Don't return password by default in queries
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    alternatePhone: {
      type: String,
      trim: true,
      default: '',
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other', 'prefer_not_to_say'],
      default: 'prefer_not_to_say',
    },
    maritalStatus: {
      type: String,
      enum: ['single', 'married', 'divorced', 'widowed', 'other'],
      default: 'single',
    },
    role: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Role',
      required: [true, 'User role is required'],
    },
    roleName: {
      type: String,
      uppercase: true,
      trim: true, // Denormalized role string (e.g., "SUPER_ADMIN", "DOCTOR", "PATIENT") for fast access
    },
    profileImage: {
      type: String,
      default: '',
    },
    patientId: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    address: {
      street: { type: String, default: '' },
      line2: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      postalCode: { type: String, default: '' },
      country: { type: String, default: 'USA' },
    },
    permanentAddress: {
      street: { type: String, default: '' },
      line2: { type: String, default: '' },
      city: { type: String, default: '' },
      state: { type: String, default: '' },
      postalCode: { type: String, default: '' },
      country: { type: String, default: 'USA' },
    },
    bloodGroup: {
      type: String,
      enum: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Unknown'],
      default: 'Unknown',
    },
    emergencyContact: {
      name: { type: String, default: '' },
      relation: { type: String, default: '' },
      relationship: { type: String, default: '' },
      phone: { type: String, default: '' },
      alternatePhone: { type: String, default: '' },
      address: { type: String, default: '' },
    },
    identification: {
      type: { type: String, default: 'National ID', trim: true },
      number: { type: String, default: '', trim: true },
    },
    insurance: {
      provider: { type: String, default: '', trim: true },
      policyNumber: { type: String, default: '', trim: true },
      memberId: { type: String, default: '', trim: true },
      policyHolderName: { type: String, default: '', trim: true },
      relationship: { type: String, default: '', trim: true },
      coverageDetails: { type: String, default: '', trim: true },
      validityDate: { type: Date, default: null },
    },
    medicalHistory: {
      chronicConditions: { type: [String], default: [] },
      currentMedications: { type: String, default: '', trim: true },
      previousHistory: { type: String, default: '', trim: true },
      notes: { type: String, default: '', trim: true },
    },
    visitInfo: {
      visitType: { type: String, default: 'New Patient Registration', trim: true },
      department: { type: String, default: '', trim: true },
      doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      doctorName: { type: String, default: '', trim: true },
      notes: { type: String, default: '', trim: true },
    },
    consent: {
      dataAccuracyConfirmed: { type: Boolean, default: false },
      dataStorageConsent: { type: Boolean, default: false },
      communicationConsent: { type: Boolean, default: false },
      consentedAt: { type: Date, default: null },
    },
    allergies: {
      type: [String],
      default: [],
    },
    // Patient status & lifecycle management
    patientStatus: {
      type: String,
      enum: ['active', 'admitted', 'discharged', 'transferred', 'referred', 'archived'],
      default: 'active',
      index: true,
    },
    patientStatusHistory: [
      {
        status: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changerName: { type: String, default: '' },
        reason: { type: String, default: '' },
      },
    ],
    identityVerification: {
      isVerified: { type: Boolean, default: false },
      verifiedAt: { type: Date, default: null },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      verifierName: { type: String, default: '' },
      method: { type: String, default: 'Physical ID Document Inspection' },
      notes: { type: String, default: '' },
    },
    // Staff & Doctor-specific metadata
    employeeId: {
      type: String,
      trim: true,
      default: '',
    },
    designation: {
      type: String,
      trim: true,
      default: '',
    },
    specialization: {
      type: String,
      default: '',
    },
    department: {
      type: String,
      default: '',
    },
    qualification: {
      type: String,
      default: '',
    },
    institution: {
      type: String,
      default: '',
    },
    highestQualification: {
      type: String,
      default: '',
      trim: true,
    },
    yearsOfExperience: {
      type: Number,
      default: 0,
    },
    previousOrganization: {
      type: String,
      default: '',
    },
    licenseNumber: {
      type: String,
      default: '',
    },
    licenseExpiryDate: {
      type: Date,
      default: null,
    },
    joiningDate: {
      type: Date,
      default: Date.now,
    },
    employmentType: {
      type: String,
      enum: ['full_time', 'part_time', 'contract', 'intern', 'consultant', 'temporary'],
      default: 'full_time',
    },
    probationEndDate: {
      type: Date,
      default: null,
    },
    noticePeriodDays: {
      type: Number,
      default: 30,
    },
    reportingManager: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    documents: [
      {
        documentName: { type: String, default: 'Document', trim: true },
        documentType: { type: String, default: 'other', trim: true },
        category: { type: String, default: 'other', trim: true },
        fileUrl: { type: String, default: '' },
        fileKey: { type: String, default: '' },
        originalName: { type: String, default: '' },
        fileSize: { type: Number, default: 0 },
        mimeType: { type: String, default: '' },
        uploadDate: { type: Date, default: Date.now },
        expiryDate: { type: Date, default: null },
        uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        uploaderName: { type: String, default: '' },
        verificationStatus: {
          type: String,
          enum: ['pending', 'verified', 'rejected'],
          default: 'pending',
        },
        verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        verifierName: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        verificationNotes: { type: String, default: '' },
      },
    ],
    consultationFee: {
      type: Number,
      default: 50,
    },
    availableDays: {
      type: [String],
      default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    },
    availableTimeSlots: {
      type: [String],
      default: ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM'],
    },
    workingHours: {
      start: { type: String, default: '09:00 AM' },
      end: { type: String, default: '05:00 PM' },
    },
    slotDurationMinutes: {
      type: Number,
      default: 30,
    },
    bufferTimeMinutes: {
      type: Number,
      default: 10,
    },
    blockedDates: [
      {
        date: { type: String, required: true },
        reason: { type: String, default: 'Doctor unavailable' },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    leaveEntitlements: {
      casualLeave: { type: Number, default: 12 },
      sickLeave: { type: Number, default: 10 },
      annualLeave: { type: Number, default: 15 },
      emergencyLeave: { type: Number, default: 5 },
      studyLeave: { type: Number, default: 7 },
    },
    otQualifications: {
      eligibleRoles: [{ type: String }], // 'primary_surgeon', 'assistant_surgeon', 'anesthetist', 'scrub_nurse', 'circulating_nurse', 'ot_nurse', 'ot_technician', 'anesthesia_technician'
      specializedSkills: [{ type: String }],
      approvedSpecialties: [{ type: String }],
      certifications: [
        {
          title: { type: String, default: '' },
          issuingBody: { type: String, default: '' },
          issueDate: { type: Date, default: null },
          expiryDate: { type: Date, default: null },
          certificateNumber: { type: String, default: '' },
          verified: { type: Boolean, default: true },
        },
      ],
      trainingStatus: {
        type: String,
        enum: ['certified', 'in_training', 'pending_evaluation', 'expired'],
        default: 'certified',
      },
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
    },
    branchCode: {
      type: String,
      default: 'MAIN-01',
      trim: true,
    },
    status: {
      type: String,
      enum: [
        'pending',
        'pending_verification',
        'active',
        'suspended',
        'rejected',
        'inactive',
        'on_probation',
        'on_notice',
        'resigned',
        'terminated',
      ],
      default: 'active',
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        previousStatus: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
        effectiveDate: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changerName: { type: String, default: '' },
        reason: { type: String, default: '' },
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    refreshTokens: [
      {
        token: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
        expiresAt: { type: Date, required: true },
      },
    ],
    lastLogin: {
      type: Date,
      default: null,
    },
    passwordResetToken: String,
    passwordResetExpires: Date,
    mustChangePassword: {
      type: Boolean,
      default: false,
    },
    preferences: {
      type: mongoose.Schema.Types.Mixed,
      default: {
        theme: 'system',
        language: 'en',
        dateFormat: 'DD/MM/YYYY',
        timeFormat: '12h',
        dashboardPreference: 'default',
        notifications: {
          email: true,
          appointments: true,
          system: true,
          billing: true,
          reminders: true,
          operational: true,
        },
      },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual for full name
userSchema.virtual('fullName').get(function () {
  return [this.firstName, this.middleName, this.lastName].filter(Boolean).join(' ');
});

// Pre-save hook: Hash password before saving if modified
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;

  // Prevent double-hashing if password is already a valid bcrypt hash
  if (this.password && /^\$2[aby]?\$\d{2}\$[./A-Za-z0-9]{53}$/.test(this.password)) {
    return;
  }

  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Method: Compare candidate password with stored hash
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

// Method: Generate Access Token (Short-lived)
userSchema.methods.generateAccessToken = function (permissions = []) {
  const secret = process.env.JWT_SECRET || 'fallback_jwt_secret_dev_mode_only_change_in_prod';
  const expiresIn = process.env.JWT_EXPIRES_IN || '15m';

  return jwt.sign(
    {
      id: this._id,
      email: this.email,
      role: (this.roleName || 'patient').toLowerCase(),
      permissions: permissions,
      mustChangePassword: Boolean(this.mustChangePassword),
    },
    secret,
    { expiresIn }
  );
};

// Method: Generate Refresh Token (Long-lived)
userSchema.methods.generateRefreshToken = function () {
  const secret = process.env.JWT_REFRESH_SECRET || 'fallback_refresh_secret_dev_mode_only';
  const expiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

  return jwt.sign(
    {
      id: this._id,
    },
    secret,
    { expiresIn }
  );
};

userSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('User', userSchema);
