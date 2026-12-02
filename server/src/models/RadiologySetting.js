/**
 * Radiology Setting Model
 * 
 * Centralized configuration schema for the Radiology & Imaging portal:
 * - General & portal preferences (portal name, department, timezone, operating hours)
 * - Imaging workflow rules (priorities, prefixes, hold policies, QC requirements)
 * - Modality & procedure configuration (modality flags, duration, contrast)
 * - Appointment & scheduling preferences (intervals, booking rules, waitlist, conflict prevention)
 * - Technician & radiologist assignment rules (eligibility, availability validation)
 * - Reports & verification workstation settings (templates, required sections, release gates)
 * - Notification triggers & alert channels (stat notifications, lead reminders)
 * - Global billing integration preferences (triggers, tax, discounts, refund policies)
 * - Records & file management policies (file limits, retention periods, storage status)
 * - Security & RBAC auditing
 * 
 * Strictly isolated per hospital tenant and branch code.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const radiologySettingSchema = new mongoose.Schema(
  {
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: [true, 'Hospital tenant reference is required'],
      index: true,
    },
    branchCode: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      uppercase: true,
      index: true,
    },

    // ── SECTION 1: GENERAL & PORTAL PREFERENCES ──
    general: {
      portalName: {
        type: String,
        default: 'Radiology & Imaging Portal',
        trim: true,
      },
      departmentName: {
        type: String,
        default: 'Radiology & Imaging',
        trim: true,
      },
      contactEmail: {
        type: String,
        default: 'radiology@hospital.org',
        trim: true,
        lowercase: true,
      },
      contactPhone: {
        type: String,
        default: '+1 (555) 234-5678',
        trim: true,
      },
      location: {
        type: String,
        default: 'Floor 1, West Wing Diagnostic Suite',
        trim: true,
      },
      accreditation: {
        type: String,
        default: 'ACR Accredited / MQSA Certified',
        trim: true,
      },
      workingDays: {
        type: [String],
        default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      },
      openingTime: {
        type: String,
        default: '08:00 AM',
        trim: true,
      },
      closingTime: {
        type: String,
        default: '08:00 PM',
        trim: true,
      },
      statCoverage24x7: {
        type: Boolean,
        default: true,
      },
      timezone: {
        type: String,
        default: 'America/New_York',
        trim: true,
      },
      dateFormat: {
        type: String,
        default: 'DD/MM/YYYY',
        trim: true,
      },
      timeFormat: {
        type: String,
        default: '12h',
        trim: true,
      },
      defaultCalendarView: {
        type: String,
        enum: ['day', 'week', 'month', 'agenda'],
        default: 'week',
      },
      defaultPageSize: {
        type: Number,
        default: 25,
      },
    },

    // ── SECTION 2: IMAGING WORKFLOW SETTINGS ──
    workflow: {
      defaultPriority: {
        type: String,
        enum: ['Routine', 'Urgent', 'Stat'],
        default: 'Routine',
      },
      allowedPriorities: {
        type: [String],
        default: ['Routine', 'Urgent', 'Stat'],
      },
      requestPrefix: {
        type: String,
        default: 'RAD-',
        trim: true,
        uppercase: true,
      },
      accessionPrefix: {
        type: String,
        default: 'ACC-',
        trim: true,
        uppercase: true,
      },
      requireClinicalHistory: {
        type: Boolean,
        default: true,
      },
      requirePreparationCheck: {
        type: Boolean,
        default: true,
      },
      requireQualityCheck: {
        type: Boolean,
        default: true,
      },
      allowTechnicianComplete: {
        type: Boolean,
        default: true,
      },
      requireHoldReason: {
        type: Boolean,
        default: true,
      },
      requireCancelReason: {
        type: Boolean,
        default: true,
      },
      autoHoldDelayMinutes: {
        type: Number,
        default: 120,
        min: 15,
        max: 1440,
      },
    },

    // ── SECTION 3: MODALITY & PROCEDURE CONFIGURATION ──
    modalities: {
      xray: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 15 },
        contrastSupported: { type: Boolean, default: false },
        prepNotes: { type: String, default: 'Remove metallic items and jewelry from imaging field.' },
      },
      ct: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 30 },
        contrastSupported: { type: Boolean, default: true },
        prepNotes: { type: String, default: 'Fasting 4 hours prior for IV contrast; check recent serum creatinine.' },
      },
      mri: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 45 },
        contrastSupported: { type: Boolean, default: true },
        prepNotes: { type: String, default: 'Safety checklist mandatory; screen for pacemakers, cochlear implants, or metal implants.' },
      },
      ultrasound: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 30 },
        contrastSupported: { type: Boolean, default: false },
        prepNotes: { type: String, default: 'Pelvic/obstetric scans require full urinary bladder (32 oz water 1 hour prior).' },
      },
      mammography: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 20 },
        contrastSupported: { type: Boolean, default: false },
        prepNotes: { type: String, default: 'Avoid deodorant, talcum powder, or lotions on underarms and chest.' },
      },
      petCt: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 60 },
        contrastSupported: { type: Boolean, default: true },
        prepNotes: { type: String, default: 'Strict fasting 6 hours prior; blood glucose check mandatory prior to radiotracer injection.' },
      },
      fluoroscopy: {
        enabled: { type: Boolean, default: true },
        defaultDuration: { type: Number, default: 30 },
        contrastSupported: { type: Boolean, default: true },
        prepNotes: { type: String, default: 'NPO after midnight for upper GI series.' },
      },
    },

    // ── SECTION 4: APPOINTMENT & SCHEDULING PREFERENCES ──
    scheduling: {
      defaultDurationMinutes: {
        type: Number,
        default: 30,
        min: 10,
        max: 240,
      },
      slotIntervalMinutes: {
        type: Number,
        default: 15,
        min: 5,
        max: 60,
      },
      minAdvanceBookingHours: {
        type: Number,
        default: 2,
        min: 0,
        max: 72,
      },
      maxAdvanceBookingDays: {
        type: Number,
        default: 90,
        min: 7,
        max: 365,
      },
      bookingCutoffHours: {
        type: Number,
        default: 1,
        min: 0,
        max: 24,
      },
      allowPatientReschedule: {
        type: Boolean,
        default: true,
      },
      minRescheduleNoticeHours: {
        type: Number,
        default: 4,
        min: 1,
        max: 48,
      },
      requireCancellationReason: {
        type: Boolean,
        default: true,
      },
      enableWaitingList: {
        type: Boolean,
        default: true,
      },
      waitingListAutoOfferHours: {
        type: Number,
        default: 24,
        min: 1,
        max: 72,
      },
      preventDoubleBooking: {
        type: Boolean,
        default: true,
      },
      enforceHolidayRestrictions: {
        type: Boolean,
        default: true,
      },
      enforceStaffLeaveRestrictions: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION 5: TECHNICIAN & RADIOLOGIST ASSIGNMENT ──
    staffAssignment: {
      autoAssignmentEnabled: {
        type: Boolean,
        default: false,
      },
      assignmentMode: {
        type: String,
        enum: ['Workload_Balanced', 'Modality_Specialist', 'Manual_Only'],
        default: 'Manual_Only',
      },
      eligibleRoles: {
        type: [String],
        default: ['radiology_staff', 'radiology_technician', 'technician', 'radiologist', 'doctor'],
      },
      enforceBranchStaffOnly: {
        type: Boolean,
        default: true,
      },
      validateStaffAvailability: {
        type: Boolean,
        default: true,
      },
      allowCrossModalityAssignment: {
        type: Boolean,
        default: false,
      },
      reassignmentRoles: {
        type: [String],
        default: ['hospital_admin', 'super_admin', 'radiologist'],
      },
    },

    // ── SECTION 6: REPORTS & VERIFICATION WORKSTATION ──
    reporting: {
      defaultTemplate: {
        type: String,
        default: 'Standard Diagnostic',
        trim: true,
      },
      requiredSections: {
        type: [String],
        default: ['Clinical Indication', 'Technique', 'Findings', 'Impression'],
      },
      requireConsultantVerification: {
        type: Boolean,
        default: true,
      },
      preventSelfVerification: {
        type: Boolean,
        default: true, // Separation of duties: technician cannot self-verify report
      },
      allowAmendments: {
        type: Boolean,
        default: true,
      },
      requireAmendmentReason: {
        type: Boolean,
        default: true,
      },
      autoReleaseToPatientPortal: {
        type: Boolean,
        default: true,
      },
      criticalAlertImmediateNotify: {
        type: Boolean,
        default: true, // Mandatory clinical safety policy
      },
      criticalAcknowledgmentTimeoutMinutes: {
        type: Number,
        default: 60,
        min: 15,
        max: 240,
      },
      reportHeaderTitle: {
        type: String,
        default: 'HMS CENTRAL RADIOLOGY & IMAGING',
        trim: true,
      },
      reportSubHeader: {
        type: String,
        default: 'DEPARTMENT OF DIAGNOSTIC RADIOLOGY',
        trim: true,
      },
      reportFooterDisclaimer: {
        type: String,
        default: 'Electronically signed and verified by a board-certified radiologist. Valid without physical signature.',
        trim: true,
      },
    },

    // ── SECTION 7: NOTIFICATIONS & REMINDER PREFERENCES ──
    notifications: {
      notifyOnNewRequest: { type: Boolean, default: true },
      notifyOnAppointmentBooked: { type: Boolean, default: true },
      notifyOnAppointmentRescheduled: { type: Boolean, default: true },
      notifyOnAppointmentCancelled: { type: Boolean, default: true },
      notifyOnStudyReady: { type: Boolean, default: true },
      notifyOnReportReady: { type: Boolean, default: true },
      notifyOnReportReleased: { type: Boolean, default: true },
      notifyOnCriticalFindings: { type: Boolean, default: true }, // Mandatory
      notifyOnBillingGenerated: { type: Boolean, default: true },
      reminderLeadHours: { type: Number, default: 24, min: 1, max: 72 },
      channels: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
      },
    },

    // ── SECTION 8: BILLING & INVOICING PREFERENCES ──
    billing: {
      billingTrigger: {
        type: String,
        enum: ['On_Request_Creation', 'On_Study_Completion', 'On_Report_Release', 'Manual'],
        default: 'On_Request_Creation',
      },
      defaultCategory: {
        type: String,
        default: 'Radiology',
        trim: true,
      },
      requirePaymentBeforeRelease: {
        type: Boolean,
        default: false, // Clinical policy: reports are released unless explicitly restricted
      },
      allowDiscountOnInvoices: {
        type: Boolean,
        default: true,
      },
      maxDiscountPercent: {
        type: Number,
        default: 20,
        min: 0,
        max: 100,
      },
      taxRatePercent: {
        type: Number,
        default: 5,
        min: 0,
        max: 50,
      },
      autoSendPaymentReminders: {
        type: Boolean,
        default: true,
      },
      paymentReminderDays: {
        type: Number,
        default: 7,
        min: 1,
        max: 60,
      },
      requireRefundSupervisorApproval: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION 9: RECORDS & FILE MANAGEMENT ──
    recordsManagement: {
      permittedFileExtensions: {
        type: [String],
        default: ['dcm', 'dicom', 'jpg', 'jpeg', 'png', 'pdf', 'zip'],
      },
      maxUploadSizeBytes: {
        type: Number,
        default: 26214400, // 25 MB
        min: 1048576, // 1 MB
        max: 52428800, // 50 MB
      },
      allowPatientDownload: {
        type: Boolean,
        default: true,
      },
      allowDoctorDownload: {
        type: Boolean,
        default: true,
      },
      retentionYearsAdult: {
        type: Number,
        default: 7,
        min: 1,
        max: 30,
      },
      retentionYearsPediatric: {
        type: Number,
        default: 10,
        min: 1,
        max: 30,
      },
      storageVolumeType: {
        type: String,
        default: 'Encrypted Local Clinical Volume',
        trim: true,
      },
    },

    // ── SECTION 10: SECURITY & RBAC POLICIES ──
    security: {
      enforceStrictRBAC: {
        type: Boolean,
        default: true,
      },
      auditAllConfigurationChanges: {
        type: Boolean,
        default: true,
      },
      requireAdminForModalityToggle: {
        type: Boolean,
        default: true,
      },
      maskConfidentialIdentifiers: {
        type: Boolean,
        default: true,
      },
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedByEmail: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to guarantee uniqueness per hospital branch
radiologySettingSchema.index({ hospital: 1, branchCode: 1 }, { unique: true });

radiologySettingSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('RadiologySetting', radiologySettingSchema);

