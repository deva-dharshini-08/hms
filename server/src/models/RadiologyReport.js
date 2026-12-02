/**
 * Radiology & Imaging Report Model
 * 
 * Diagnostic radiology studies (X-Ray, MRI, CT, Ultrasound) and interpretations.
 * Full end-to-end workflow:
 * Request → Accept → Schedule → Preparation → Queue → Study → Report → Verification → Final
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const radiologyReportSchema = new mongoose.Schema(
  {
    // ── Identity ──────────────────────────────────────────────
    requestId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
      index: true,
    },
    patientId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    patientName: {
      type: String,
      default: '',
      trim: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Ordering physician is required'],
    },
    doctorName: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      default: 'Radiology',
      trim: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      index: true,
      default: null,
    },
    hospitalBranch: {
      type: String,
      trim: true,
      default: '',
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null,
    },
    billingStatus: {
      type: String,
      enum: ['Unbilled', 'Billed', 'Paid', 'Partially Paid', 'Refunded', 'Partially Refunded'],
      default: 'Unbilled',
      index: true,
    },

    // ── Study Information ─────────────────────────────────────
    examinationName: {
      type: String,
      required: [true, 'Examination name is required'],
      trim: true,
    },
    modality: {
      type: String,
      enum: ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan', 'Fluoroscopy', 'Other', 'CT', 'US', 'PET-CT'],
      default: 'X-Ray',
      index: true,
    },
    bodyPart: {
      type: String,
      default: '',
      trim: true,
    },
    studyType: {
      type: String,
      default: '',
      trim: true,
    },
    clinicalIndication: {
      type: String,
      default: '',
      trim: true,
    },
    laterality: {
      type: String,
      enum: ['Not Applicable', 'Left', 'Right', 'Bilateral'],
      default: 'Not Applicable',
    },
    contrastRequired: {
      type: String,
      enum: ['No', 'Yes', 'To Be Determined', 'true', 'false'],
      default: 'No',
      set: (v) => {
        if (v === true || v === 'true' || v === 'Yes') return 'Yes';
        if (v === false || v === 'false' || v === 'No') return 'No';
        return v || 'No';
      },
    },
    relevantSymptoms: {
      type: String,
      default: '',
      trim: true,
    },
    clinicalHistory: {
      type: String,
      default: '',
      trim: true,
    },
    provisionalDiagnosis: {
      type: String,
      default: '',
      trim: true,
    },
    specialInstructions: {
      type: String,
      default: '',
      trim: true,
    },
    previousImagingReference: {
      type: String,
      default: '',
      trim: true,
    },
    patientType: {
      type: String,
      enum: ['OPD', 'IPD', 'Emergency'],
      default: 'OPD',
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
      set: (v) => (mongoose.isValidObjectId(v) ? v : null),
    },
    bedReference: {
      type: String,
      default: '',
      trim: true,
    },
    referringDepartment: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Priority & Scheduling Requirements ─────────────────────
    priority: {
      type: String,
      enum: ['Routine', 'Urgent', 'STAT', 'Emergency', 'routine', 'urgent', 'stat', 'emergency'],
      default: 'Routine',
      index: true,
    },
    requestedDate: {
      type: Date,
      default: Date.now,
    },
    preferredTime: {
      type: String,
      default: '',
      trim: true,
    },
    schedulingNotes: {
      type: String,
      default: '',
      trim: true,
    },
    specialPreparationInstructions: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Financial & Billing Integration ────────────────────────
    serviceCharge: {
      type: Number,
      default: 0,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    finalAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    invoiceReference: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Dates ─────────────────────────────────────────────────
    examinationDate: {
      type: Date,
      default: Date.now,
    },

    // ── Workflow Status ───────────────────────────────────────
    status: {
      type: String,
      enum: [
        'Draft',
        'Pending',
        'Submitted',
        'Accepted',
        'Scheduled',
        'Ready for Imaging',
        'Patient Ready',
        'Checked In',
        'In Queue',
        'In Progress',
        'Images Acquired',
        'Quality Check Pending',
        'Completed',
        'On Hold',
        'Report Draft',
        'Pending Verification',
        'Report Pending Verification',
        'Under Review',
        'Returned for Correction',
        'Returned',
        'Verified',
        'Ready for Release',
        'Released',
        'Amended',
        'Cancelled',
        'Rejected',
      ],
      default: 'Pending',
      index: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    activityHistory: [
      {
        status: { type: String, default: '' },
        action: { type: String, default: '' },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
        notes: { type: String, default: '' },
        reason: { type: String, default: '' },
      },
    ],

    // ── Scheduling ────────────────────────────────────────────
    scheduledDate: {
      type: Date,
      default: null,
    },
    scheduledTime: {
      type: String,
      default: '',
      trim: true,
    },
    scheduledRoom: {
      type: String,
      default: '',
      trim: true,
    },
    assignedStaff: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedTechnician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedRadiologist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    equipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyEquipment',
      default: null,
    },
    room: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Patient Preparation ───────────────────────────────────
    preparationStatus: {
      type: String,
      enum: ['Not Started', 'In Progress', 'Ready', 'Hold', 'Cancelled'],
      default: 'Not Started',
    },
    preparationNotes: {
      type: String,
      default: '',
      trim: true,
    },
    consentObtained: {
      type: Boolean,
      default: false,
    },
    patientVerified: {
      type: Boolean,
      default: false,
    },

    // ── Queue Management ──────────────────────────────────────
    queuePosition: {
      type: Number,
      default: null,
    },
    queueEnteredAt: {
      type: Date,
      default: null,
    },
    queueStartedAt: {
      type: Date,
      default: null,
    },
    queueCompletedAt: {
      type: Date,
      default: null,
    },

    // ── Study Processing & Modality Tracking ─────────────────
    studyId: {
      type: String,
      sparse: true,
      trim: true,
      index: true,
    },
    accessionNumber: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyAppointment',
      default: null,
      index: true,
    },
    appointmentId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    studyNotes: {
      type: String,
      default: '',
      trim: true,
    },
    technicianNotes: {
      type: String,
      default: '',
      trim: true,
    },
    seriesCount: {
      type: Number,
      default: 0,
    },
    imagesCount: {
      type: Number,
      default: 0,
    },
    radiationDose: {
      type: String,
      default: '',
      trim: true,
    },
    contrastBatch: {
      type: String,
      default: '',
      trim: true,
    },
    contrastVolume: {
      type: String,
      default: '',
      trim: true,
    },
    studyStartedAt: {
      type: Date,
      default: null,
    },
    studyCompletedAt: {
      type: Date,
      default: null,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    // Quality Check Lifecycle
    qualityCheckStatus: {
      type: String,
      enum: ['Pending', 'Passed', 'Failed', 'Not Applicable'],
      default: 'Pending',
      index: true,
    },
    qualityCheckedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    qualityCheckedAt: {
      type: Date,
      default: null,
    },
    qualityCheckNotes: {
      type: String,
      default: '',
      trim: true,
    },
    // On-Hold and Delay Management
    onHold: {
      type: Boolean,
      default: false,
      index: true,
    },
    holdReason: {
      type: String,
      default: '',
      trim: true,
    },
    holdStartedAt: {
      type: Date,
      default: null,
    },
    holdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    statusBeforeHold: {
      type: String,
      default: '',
    },
    holdHistory: [
      {
        heldAt: { type: Date, default: Date.now },
        heldBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        heldByName: { type: String, default: 'Staff' },
        reason: { type: String, default: '' },
        resumedAt: { type: Date, default: null },
        resumedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        resumedByName: { type: String, default: '' },
      },
    ],
    isDelayed: {
      type: Boolean,
      default: false,
      index: true,
    },
    delayReason: {
      type: String,
      default: '',
      trim: true,
    },
    delaySeverity: {
      type: String,
      enum: ['low', 'medium', 'high', ''],
      default: '',
    },
    // Structured Study Operational Notes
    studyNotesList: [
      {
        note: { type: String, required: true },
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        authorName: { type: String, default: 'Staff' },
        authorRole: { type: String, default: '' },
        category: {
          type: String,
          enum: ['General', 'Technical', 'Safety', 'Clinical', 'Administrative'],
          default: 'General',
        },
        createdAt: { type: Date, default: Date.now },
      },
    ],
    // Safety Checklist
    safetyChecklist: {
      pregnancyCheck: { type: Boolean, default: false },
      mriMetalCheck: { type: Boolean, default: false },
      contrastAllergyCheck: { type: Boolean, default: false },
      fastingCheck: { type: Boolean, default: false },
      egfrCreatinineCheck: { type: Boolean, default: false },
      verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      verifiedAt: { type: Date, default: null },
      notes: { type: String, default: '' },
    },

    // ── Report Entry & Structured Diagnostic Interpretation ──
    reportId: {
      type: String,
      sparse: true,
      trim: true,
      index: true,
    },
    technique: {
      type: String,
      trim: true,
      default: '',
    },
    comparison: {
      type: String,
      trim: true,
      default: '',
    },
    findings: {
      type: String,
      trim: true,
      default: '',
    },
    impression: {
      type: String,
      trim: true,
      default: '',
    },
    recommendations: {
      type: String,
      trim: true,
      default: '',
    },
    reportDraft: {
      type: String,
      trim: true,
      default: '',
    },
    version: {
      type: Number,
      default: 1,
    },
    reportingRadiologist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reportingRadiologistName: {
      type: String,
      trim: true,
      default: '',
    },
    reportSubmittedAt: {
      type: Date,
      default: null,
    },
    reportSubmittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    // ── Original radiologist field (kept for backward compatibility) ──
    radiologist: {
      type: String,
      trim: true,
      default: '',
    },

    // ── Report Verification ───────────────────────────────────
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verifiedByName: {
      type: String,
      trim: true,
      default: '',
    },
    verificationNotes: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Correction / Return ───────────────────────────────────
    returnedAt: {
      type: Date,
      default: null,
    },
    returnedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    returnedByName: {
      type: String,
      trim: true,
      default: '',
    },
    returnReason: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Critical / Abnormal Findings ──────────────────────────
    isCritical: {
      type: Boolean,
      default: false,
      index: true,
    },
    criticalSeverity: {
      type: String,
      enum: ['Abnormal', 'Critical'],
      default: 'Abnormal',
    },
    criticalCategory: {
      type: String,
      default: '',
      trim: true,
    },
    criticalPhysicianNotes: {
      type: String,
      default: '',
      trim: true,
    },
    criticalNotified: {
      type: Boolean,
      default: false,
    },
    criticalNotifiedAt: {
      type: Date,
      default: null,
    },
    criticalAcknowledged: {
      type: Boolean,
      default: false,
    },
    criticalAcknowledgedAt: {
      type: Date,
      default: null,
    },
    criticalAcknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    criticalAcknowledgedByName: {
      type: String,
      default: '',
      trim: true,
    },
    criticalNotes: {
      type: String,
      default: '',
      trim: true,
    },
    criticalAcknowledgmentNotes: {
      type: String,
      default: '',
      trim: true,
    },

    // ── Document / Attachment & Release ───────────────────────
    documentUrl: {
      type: String,
      default: '',
    },
    isReleased: {
      type: Boolean,
      default: false,
      index: true,
    },
    releasedAt: {
      type: Date,
      default: null,
    },
    releasedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    releasedByName: {
      type: String,
      trim: true,
      default: '',
    },
    internalNotes: {
      type: String,
      default: '',
      trim: true,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },
    amendments: [
      {
        version: {
          type: Number,
          default: 1,
        },
        amendedAt: {
          type: Date,
          default: Date.now,
        },
        amendedBy: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        amendedByName: {
          type: String,
          default: '',
        },
        previousTechnique: {
          type: String,
          default: '',
        },
        previousComparison: {
          type: String,
          default: '',
        },
        previousFindings: {
          type: String,
          default: '',
        },
        previousImpression: {
          type: String,
          default: '',
        },
        previousRecommendations: {
          type: String,
          default: '',
        },
        amendmentReason: {
          type: String,
          default: '',
        },
      },
    ],
    attachments: [
      {
        name: {
          type: String,
          default: '',
        },
        url: {
          type: String,
          default: '',
        },
        fileType: {
          type: String,
          default: 'image/jpeg',
        },
        size: {
          type: Number,
          default: 0,
        },
        category: {
          type: String,
          default: 'General',
        },
        uploadedBy: {
          type: String,
          default: '',
        },
        uploadedById: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null,
        },
        uploadedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual for appointment status
radiologyReportSchema.virtual('appointmentStatus').get(function () {
  if (this.status === 'Cancelled' || this.status === 'Rejected') return 'Cancelled';
  if (['Completed', 'Report Draft', 'Report Pending Verification', 'Verified', 'Released'].includes(this.status)) return 'Completed';
  if (['Scheduled', 'Patient Ready', 'In Queue', 'In Progress'].includes(this.status) || this.scheduledDate) return 'Scheduled';
  return 'Not Scheduled';
});

// Auto-assign human-readable requestId, studyId, and reportId if not provided
radiologyReportSchema.pre('save', function () {
  if (!this.requestId) {
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    this.requestId = `RAD-${new Date().getFullYear()}-${randomHex}`;
  }
  if (!this.studyId) {
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    this.studyId = `STD-RAD-${new Date().getFullYear()}-${randomHex}`;
  }
  if (!this.accessionNumber && this.studyId) {
    this.accessionNumber = this.studyId.replace('STD-', 'ACC-');
  }
  if (!this.reportId) {
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    this.reportId = `REP-RAD-${new Date().getFullYear()}-${randomHex}`;
  }
});

// Indexes for common queries
radiologyReportSchema.index({ status: 1, scheduledDate: 1 });
radiologyReportSchema.index({ modality: 1, status: 1 });
radiologyReportSchema.index({ isCritical: 1, criticalAcknowledged: 1 });
radiologyReportSchema.index({ assignedStaff: 1, status: 1 });
radiologyReportSchema.index({ assignedTechnician: 1, status: 1 });
radiologyReportSchema.index({ assignedRadiologist: 1, status: 1 });
radiologyReportSchema.index({ onHold: 1, isDelayed: 1 });
radiologyReportSchema.index({ patient: 1, createdAt: -1 });
radiologyReportSchema.index({ hospital: 1, hospitalBranch: 1 });

radiologyReportSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('RadiologyReport', radiologyReportSchema);
