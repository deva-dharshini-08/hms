/**
 * Surgery / Surgical Booking Model
 * 
 * Manages the complete lifecycle of operation theatre bookings, surgical procedures,
 * clinical team assignments, pre-operative readiness checklists, live progress,
 * and post-operative follow-up notes.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const surgerySchema = new mongoose.Schema(
  {
    bookingId: {
      type: String,
      required: [true, 'Surgery booking ID is required'],
      trim: true,
      uppercase: true, // e.g. "SURG-2026-001"
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
      index: true,
    },
    patientId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    patientName: {
      type: String,
      required: true,
      trim: true,
    },
    patientAge: {
      type: Number,
      default: null,
    },
    patientGender: {
      type: String,
      default: 'Unknown',
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
      index: true,
    },
    admissionId: {
      type: String,
      default: '',
      trim: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: [true, 'Hospital reference is required'],
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      index: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      default: 'General Surgery',
      trim: true,
      index: true,
    },
    procedureName: {
      type: String,
      required: [true, 'Procedure name is required'],
      trim: true,
    },
    procedureCategory: {
      type: String,
      enum: ['Elective', 'Emergency', 'Urgent', 'Day Care', 'Diagnostic', 'Reconstructive'],
      default: 'Elective',
    },
    priority: {
      type: String,
      enum: ['elective', 'routine', 'urgent', 'emergency'],
      default: 'elective',
      index: true,
    },
    operationTheatre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OperationTheatre',
      required: [true, 'Operation theatre reference is required'],
      index: true,
    },
    theatreName: {
      type: String,
      required: true,
      trim: true,
    },
    theatreCode: {
      type: String,
      default: 'OT-01',
      trim: true,
    },
    scheduledDate: {
      type: Date,
      required: [true, 'Scheduled date is required'],
      index: true,
    },
    scheduledDateStr: {
      type: String, // 'YYYY-MM-DD'
      required: true,
      index: true,
    },
    scheduledStartTime: {
      type: String, // e.g. "09:00 AM" or "09:00"
      required: [true, 'Scheduled start time is required'],
      trim: true,
    },
    scheduledEndTime: {
      type: String, // e.g. "11:30 AM" or "11:30"
      required: [true, 'Scheduled end time is required'],
      trim: true,
    },
    expectedDurationMinutes: {
      type: Number,
      default: 120,
      min: 15,
      max: 1440,
    },
    actualStartTime: {
      type: Date,
      default: null,
    },
    actualEndTime: {
      type: Date,
      default: null,
    },
    actualDurationMinutes: {
      type: Number,
      default: null,
    },
    leadSurgeon: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Lead surgeon reference is required'],
      index: true,
    },
    leadSurgeonName: {
      type: String,
      required: true,
      trim: true,
    },
    assistantSurgeon: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assistantSurgeonName: {
      type: String,
      default: '',
      trim: true,
    },
    anesthetist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    anesthetistName: {
      type: String,
      default: '',
      trim: true,
    },
    scrubNurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    scrubNurseName: {
      type: String,
      default: '',
      trim: true,
    },
    circulatingNurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    circulatingNurseName: {
      type: String,
      default: '',
      trim: true,
    },
    otTechnician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    otTechnicianName: {
      type: String,
      default: '',
      trim: true,
    },
    surgicalTeam: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SurgicalTeam',
      default: null,
      index: true,
    },
    surgicalTeamName: {
      type: String,
      default: '',
      trim: true,
    },
    additionalStaff: [
      {
        staff: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        staffName: { type: String, default: '' },
        role: { type: String, default: '' },
        department: { type: String, default: '' },
      },
    ],
    teamAssignmentHistory: [
      {
        staff: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        staffName: { type: String, default: '' },
        role: { type: String, required: true },
        previousMember: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        previousMemberName: { type: String, default: '' },
        action: {
          type: String,
          enum: ['assigned', 'replaced', 'removed', 'role_changed', 'team_applied'],
          default: 'assigned',
        },
        reason: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changerName: { type: String, default: 'System' },
      },
    ],
    anesthesiaType: {
      type: String,
      enum: ['General', 'Spinal', 'Epidural', 'Local', 'Sedation', 'Regional', 'Topical', 'None'],
      default: 'General',
    },
    status: {
      type: String,
      enum: [
        'requested',
        'pending_review',
        'scheduled',
        'rescheduled',
        'confirmed',
        'pre_op_preparation',
        'pre_op_ready',
        'patient_in_theatre',
        'ready_for_ot',
        'patient_transferred',
        'anesthesia_induced',
        'procedure_started',
        'in_progress',
        'completed',
        'recovery',
        'pacu_recovery',
        'closed',
        'cancelled',
        'postponed',
      ],
      default: 'scheduled',
      index: true,
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        previousStatus: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changerName: { type: String, default: 'System' },
        notes: { type: String, default: '' },
      },
    ],
    // Section 8: Pre-operative Readiness Checklist
    preOpChecklist: {
      // 1. Patient & Documentation
      patientIdentityConfirmed: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      procedureAndSiteConfirmed: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      surgicalConsentSigned: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      anesthesiaConsentSigned: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      allergiesReviewed: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      clinicalDocumentationReady: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      // 2. Clinical Preparation
      preOpAssessmentComplete: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      investigationsAvailable: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      anesthesiaAssessmentClear: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      bloodCrossmatchDone: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      // 3. Operational Preparation
      theatrePrepared: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      equipmentVerified: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      consumablesReserved: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      surgicalTeamAssembled: { isComplete: { type: Boolean, default: false }, verifiedBy: String, verifiedAt: Date },
      overallReadiness: {
        type: String,
        enum: ['ready', 'incomplete', 'pending_review', 'blocked'],
        default: 'incomplete',
      },
      overallStatus: {
        type: String,
        default: 'incomplete',
      },
      completionPercentage: {
        type: Number,
        default: 0,
      },
      readinessScore: {
        type: Number,
        default: 0,
      },
      isFullyCleared: {
        type: Boolean,
        default: false,
      },
      lastCheckedAt: { type: Date, default: null },
      checkedBy: { type: String, default: '' },
    },
    // Section 11: Post-Operative Notes
    postOpNotes: {
      surgeonNotes: { type: String, default: '' },
      findings: { type: String, default: '' },
      procedureDetails: { type: String, default: '' },
      anesthesiaNotes: { type: String, default: '' },
      recoveryNotes: { type: String, default: '' },
      pacuInstructions: { type: String, default: '' },
      specimensCollected: [{ type: String }],
      specimensRemoved: { type: String, default: '' },
      implantDetails: { type: String, default: '' },
      bloodLossMl: { type: Number, default: 0 },
      complications: { type: String, default: 'None reported' },
      isComplete: { type: Boolean, default: false },
      recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      recordedByName: { type: String, default: '' },
      completedAt: { type: Date, default: null },
    },
    equipmentRequired: [{ type: String }],
    consumablesUsed: [
      {
        itemCode: String,
        itemName: String,
        quantity: Number,
        unit: String,
      },
    ],
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    postponementReason: {
      type: String,
      default: '',
      trim: true,
    },
    rescheduledToDate: {
      type: Date,
      default: null,
    },
    rescheduledHistory: [
      {
        previousDate: Date,
        previousDateStr: String,
        previousStartTime: String,
        previousEndTime: String,
        previousTheatre: { type: mongoose.Schema.Types.ObjectId, ref: 'OperationTheatre' },
        previousTheatreName: String,
        newDate: Date,
        newDateStr: String,
        newStartTime: String,
        newEndTime: String,
        newTheatre: { type: mongoose.Schema.Types.ObjectId, ref: 'OperationTheatre' },
        newTheatreName: String,
        reason: { type: String, default: '' },
        rescheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        rescheduledByName: { type: String, default: 'Staff' },
        rescheduledAt: { type: Date, default: Date.now },
      },
    ],
    bookedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

surgerySchema.virtual('bookingCode').get(function () {
  return this.bookingId;
});

surgerySchema.index({ hospital: 1, hospitalBranch: 1, scheduledDateStr: 1, status: 1 });
surgerySchema.index({ hospital: 1, bookingId: 1 }, { unique: true });
surgerySchema.index({ operationTheatre: 1, scheduledDateStr: 1 });
surgerySchema.index({ leadSurgeon: 1, scheduledDateStr: 1 });
surgerySchema.index({ anesthetist: 1, scheduledDateStr: 1 });
surgerySchema.index({ scrubNurse: 1, scheduledDateStr: 1 });

surgerySchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Surgery', surgerySchema);
