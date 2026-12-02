/**
 * Post-Op Recovery (PACU) Model
 * 
 * Manages post-operative patient recovery episodes, vitals observations,
 * pain scores, Aldrete recovery assessments, nursing care documentation,
 * clinical alerts, doctor reviews, clinical clearance, and safe bed transfers.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const postOpRecoverySchema = new mongoose.Schema(
  {
    recoveryId: {
      type: String,
      required: [true, 'Recovery ID is required'],
      trim: true,
      uppercase: true, // e.g. "REC-2026-001"
      index: true,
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
    patientGender: {
      type: String,
      default: 'Unknown',
      trim: true,
    },
    patientAge: {
      type: Number,
      default: 0,
    },
    surgery: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Surgery',
      required: [true, 'Surgery reference is required'],
      index: true,
    },
    surgeryBookingId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    procedureName: {
      type: String,
      required: true,
      trim: true,
    },
    department: {
      type: String,
      default: 'General Surgery',
      trim: true,
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
      index: true,
    },
    operationTheatre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OperationTheatre',
      default: null,
    },
    theatreName: {
      type: String,
      default: '',
      trim: true,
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
    anesthetist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    anesthetistName: {
      type: String,
      default: '',
      trim: true,
    },
    assignedNurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedNurseName: {
      type: String,
      default: '',
      trim: true,
    },
    attendingDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    attendingDoctorName: {
      type: String,
      default: '',
      trim: true,
    },
    surgeryEndTime: {
      type: Date,
      default: null,
    },
    admissionTime: {
      type: Date,
      default: Date.now,
      index: true,
    },
    recoveryRoom: {
      type: String,
      default: 'PACU Suite 1',
      trim: true,
    },
    recoveryBed: {
      type: String,
      required: [true, 'Recovery bed / bay is required'],
      trim: true,
      index: true,
    },
    recoveryBedId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bed',
      default: null,
    },
    transferSource: {
      type: String,
      default: 'OT-01',
      trim: true,
    },
    status: {
      type: String,
      enum: [
        'admitted',                  // Newly Admitted to Recovery
        'under_observation',         // Currently Under Observation
        'pending_doctor_review',     // Pending Doctor Review
        'pending_assessment',        // Pending Recovery Assessment
        'clearance_pending',         // Recovery Clearance Pending
        'ready_for_transfer',        // Ready for Authorized Transfer
        'transferred',               // Transferred to Ward/ICU/HDU
        'completed',                 // Recovery Completed & Discharged
      ],
      default: 'admitted',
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
    // Clinical Handover from Theatre Team
    clinicalHandover: {
      anesthesiaType: { type: String, default: 'General' },
      airwayManagement: { type: String, default: 'Extubated in OT' },
      airwayStatus: { type: String, default: 'Extubated / Patent' },
      consciousnessLevel: { type: String, default: 'Alert' },
      intraOpFluidsMl: { type: Number, default: 0 },
      estimatedBloodLossMl: { type: Number, default: 0 },
      bloodLossMl: { type: Number, default: 0 },
      urineOutputMl: { type: Number, default: 0 },
      intraOpMedsGiven: [{ type: String }],
      postOpSpecialInstructions: { type: String, default: '' },
      handoverGivenBy: { type: String, default: '' },
      handoverReceivedBy: { type: String, default: '' },
      notes: { type: String, default: '' },
      handoverTime: { type: Date, default: Date.now },
    },
    // Vitals and Structured Observations
    vitals: [
      {
        bp: { type: String, required: true }, // e.g. "120/80"
        systolic: { type: Number, required: true },
        diastolic: { type: Number, required: true },
        hr: { type: Number, required: true }, // bpm
        rr: { type: Number, required: true, default: 16 }, // breaths/min
        spo2: { type: Number, required: true }, // %
        temp: { type: String, required: true, default: '36.8' }, // °C
        consciousness: {
          type: String,
          enum: ['Alert', 'Voice', 'Pain', 'Unresponsive', 'Drowsy', 'Sedated', 'Responds to Voice', 'Responds to Pain'],
          default: 'Alert',
        },
        painScore: { type: Number, min: 0, max: 10, default: 0 },
        isAlert: { type: Boolean, default: false },
        alertType: { type: String, default: '' },
        notes: { type: String, default: '' },
        recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        recordedByName: { type: String, default: '' },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    // Pain Assessment & Management
    painAssessments: [
      {
        score: { type: Number, min: 0, max: 10, required: true },
        location: { type: String, default: 'Surgical incision site', trim: true },
        description: { type: String, default: 'Dull aching', trim: true },
        scale: { type: String, default: 'NRS 0-10' },
        managementAction: { type: String, default: '', trim: true },
        reassessmentScore: { type: Number, min: 0, max: 10, default: null },
        reassessmentTime: { type: Date, default: null },
        reassessedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        reassessedByName: { type: String, default: '' },
        assessedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        assessorName: { type: String, default: '' },
        assessedAt: { type: Date, default: Date.now },
        notes: { type: String, default: '' },
      },
    ],
    // Nursing Care & Clinical Notes
    nursingNotes: [
      {
        author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        authorName: { type: String, default: '' },
        noteType: {
          type: String,
          enum: ['general', 'wound_care', 'drain', 'fluid_balance', 'oxygen_support', 'handover', 'comfort'],
          default: 'general',
        },
        woundDressingStatus: { type: String, default: 'Clean, dry, intact without active strike-through bleeding' },
        drainOutputMl: { type: Number, default: 0 },
        drainColor: { type: String, default: '' },
        oxygenFlowLpm: { type: Number, default: 0 },
        oxygenDeliveryMethod: { type: String, default: 'Room Air' },
        fluidIntakeMl: { type: Number, default: 0 },
        fluidOutputMl: { type: Number, default: 0 },
        content: { type: String, required: true, trim: true },
        recordedAt: { type: Date, default: Date.now },
      },
    ],
    // Standard Recovery Assessment (Aldrete Score)
    recoveryAssessment: {
      aldreteScore: { type: mongoose.Schema.Types.Mixed, default: 10 },
      score: { type: Number, default: 10 },
      aldreteScoreDetails: {
        activity: { type: Number, min: 0, max: 2, default: 2 },
        respiration: { type: Number, min: 0, max: 2, default: 2 },
        circulation: { type: Number, min: 0, max: 2, default: 2 },
        consciousness: { type: Number, min: 0, max: 2, default: 2 },
        o2Saturation: { type: Number, min: 0, max: 2, default: 2 },
        totalScore: { type: Number, min: 0, max: 10, default: 10 },
      },
      nauseaVomitingStatus: { type: String, default: 'None', trim: true },
      surgicalSiteCondition: { type: String, default: 'Stable, dressing intact', trim: true },
      readinessForDischarge: { type: Boolean, default: false },
      assessedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      assessorName: { type: String, default: '' },
      assessedAt: { type: Date, default: null },
      notes: { type: String, default: '' },
    },
    // Post-Op Medications
    medications: [
      {
        drugName: { type: String, required: true, trim: true },
        dosage: { type: String, required: true, trim: true },
        route: { type: String, default: 'IV', trim: true },
        frequency: { type: String, default: 'Stat', trim: true },
        scheduledTime: { type: String, default: 'Immediate' },
        prescribedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        prescriberName: { type: String, default: '' },
        status: {
          type: String,
          enum: ['scheduled', 'administered', 'delayed', 'not_administered', 'cancelled', 'pending_verification'],
          default: 'scheduled',
        },
        administeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        administeredByName: { type: String, default: '' },
        administeredAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
    ],
    // Clinical Alerts & Complications
    clinicalAlerts: [
      {
        alertId: { type: String, required: true },
        type: {
          type: String,
          default: 'vital_abnormal',
        },
        alertType: {
          type: String,
          default: 'vital_abnormal',
        },
        status: {
          type: String,
          enum: ['active', 'resolved', 'acknowledged'],
          default: 'active',
        },
        severity: {
          type: String,
          enum: ['critical', 'warning', 'info'],
          default: 'warning',
        },
        message: { type: String, required: true },
        sourceObservation: { type: String, default: '' },
        triggeredAt: { type: Date, default: Date.now },
        isAcknowledged: { type: Boolean, default: false },
        acknowledgedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        acknowledgedByName: { type: String, default: '' },
        acknowledgedAt: { type: Date, default: null },
        isResolved: { type: Boolean, default: false },
        resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        resolvedByName: { type: String, default: '' },
        resolvedAt: { type: Date, default: null },
        resolutionNotes: { type: String, default: '' },
      },
    ],
    // Doctor Review & Clearance
    doctorReview: {
      status: {
        type: String,
        enum: [
          'pending_review',
          'review_in_progress',
          'reviewed',
          'further_observation_required',
          'transfer_recommended',
          'review_completed',
        ],
        default: 'pending_review',
      },
      reviewingDoctor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewingDoctorName: { type: String, default: '' },
      reviewedAt: { type: Date, default: null },
      clinicalObservations: { type: String, default: '' },
      recoveryAssessmentSummary: { type: String, default: '' },
      instructions: { type: String, default: '' },
      furtherMonitoringRequired: { type: Boolean, default: false },
      monitoringIntervalMinutes: { type: Number, default: 30 },
      transferRecommended: { type: Boolean, default: false },
      clearedForTransfer: { type: Boolean, default: false },
      clearedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      clearedByName: { type: String, default: '' },
      clearedAt: { type: Date, default: null },
    },
    // Recovery Checklist
    checklist: {
      vitalsStable30Min: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      patientIdentityVerified: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      surgeryHandoverCompleted: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      anesthesiaHandoverCompleted: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      initialVitalsRecorded: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      painAssessmentRecorded: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      postOpMedsReviewed: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      surgicalDressingInspected: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      clinicalDocumentationReady: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      doctorReviewCompleted: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      transferDocumentationReady: {
        isComplete: { type: Boolean, default: false },
        verifiedBy: { type: String, default: '' },
        verifiedAt: { type: Date, default: null },
        notes: { type: String, default: '' },
      },
      overallReadiness: {
        type: mongoose.Schema.Types.Mixed,
        default: 0,
      },
    },
    // Transfer Planning & Execution
    transfer: {
      recommendedDestination: {
        type: String,
        enum: ['General Ward', 'ICU', 'HDU', 'Day Care Discharge', 'Step-down Unit', 'Other'],
        default: 'General Ward',
      },
      destinationBed: { type: String, default: '' },
      destinationWard: { type: String, default: '' },
      receivingTeam: { type: String, default: '' },
      handoverNotes: { type: String, default: '' },
      isAuthorized: { type: Boolean, default: false },
      authorizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      authorizedByName: { type: String, default: '' },
      authorizedAt: { type: Date, default: null },
      actualTransferTime: { type: Date, default: null },
      transferredAt: { type: Date, default: null },
      transferredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      transferredByName: { type: String, default: '' },
      completedAt: { type: Date, default: null },
    },
    // Chronological Patient Recovery Timeline
    timeline: [
      {
        event: { type: String, required: true },
        description: { type: String, required: true },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        performerName: { type: String, default: 'Clinical Staff' },
        performerRole: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
        metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
      },
    ],
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Indexes for high performance querying and uniqueness
postOpRecoverySchema.index({ hospital: 1, hospitalBranch: 1, status: 1 });
postOpRecoverySchema.index({ hospital: 1, recoveryId: 1 }, { unique: true });
postOpRecoverySchema.index({ hospital: 1, surgery: 1 });
postOpRecoverySchema.index({ hospital: 1, patient: 1, status: 1 });
postOpRecoverySchema.index({ hospital: 1, recoveryBed: 1, status: 1 });
postOpRecoverySchema.index({ hospital: 1, admissionTime: -1 });

postOpRecoverySchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('PostOpRecovery', postOpRecoverySchema);
