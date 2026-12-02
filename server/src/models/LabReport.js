/**
 * Laboratory Report & Investigation Order Model
 * 
 * Tracks end-to-end laboratory clinical workflow:
 * Order -> Sample Collection -> Processing -> Results Entry -> Clinical Verification -> Final Report.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const labResultParameterSchema = new mongoose.Schema(
  {
    parameter: {
      type: String,
      required: true,
      trim: true,
    },
    result: {
      type: String,
      default: '',
      trim: true,
    },
    unit: {
      type: String,
      default: '',
      trim: true,
    },
    referenceRange: {
      type: String,
      default: '',
      trim: true,
    },
    flag: {
      type: String,
      enum: ['Normal', 'High', 'Low', 'Critical', 'Abnormal'],
      default: 'Normal',
    },
    method: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const sampleTimelineEventSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
      trim: true,
    },
    stage: {
      type: String,
      default: '',
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    performerName: {
      type: String,
      default: '',
      trim: true,
    },
    performerRole: {
      type: String,
      default: '',
      trim: true,
    },
    location: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const verificationHistoryEventSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
      enum: [
        'SUBMITTED',
        'UNDER_REVIEW',
        'VERIFIED',
        'REJECTED',
        'RETURNED_FOR_CORRECTION',
        'RESUBMITTED',
        'AMENDED',
        'CRITICAL_ACKNOWLEDGED',
        'REPORT_PUBLISHED',
      ],
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    performerName: {
      type: String,
      default: '',
      trim: true,
    },
    performerRole: {
      type: String,
      default: '',
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
    comments: {
      type: String,
      default: '',
      trim: true,
    },
    previousStatus: {
      type: String,
      default: '',
    },
    newStatus: {
      type: String,
      default: '',
    },
    parameterNotes: {
      type: String,
      default: '',
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  { _id: true }
);

const amendmentRecordSchema = new mongoose.Schema(
  {
    version: {
      type: Number,
      required: true,
    },
    amendedAt: {
      type: Date,
      default: Date.now,
    },
    amendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    amendedByName: {
      type: String,
      default: '',
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    previousResults: [labResultParameterSchema],
    newResults: [labResultParameterSchema],
    verificationNotes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const processingExceptionSchema = new mongoose.Schema(
  {
    exceptionType: {
      type: String,
      enum: [
        'Equipment Unavailable',
        'Equipment Malfunction',
        'Reagent Shortage / Expired',
        'Insufficient Sample Quantity',
        'Sample Quality Concern',
        'Reprocessing Required',
        'Calibration Failure',
        'Technical Issue',
        'Other Operational Exception',
      ],
      default: 'Technical Issue',
    },
    description: {
      type: String,
      required: true,
      trim: true,
    },
    reportedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reportedByName: {
      type: String,
      default: '',
      trim: true,
    },
    reportedAt: {
      type: Date,
      default: Date.now,
    },
    severity: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
    },
    status: {
      type: String,
      enum: ['Open', 'Investigating', 'Resolved'],
      default: 'Open',
    },
    resolutionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedByName: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const reprocessingHistorySchema = new mongoose.Schema(
  {
    attemptNumber: {
      type: Number,
      default: 1,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    requestedByName: {
      type: String,
      default: '',
      trim: true,
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    previousStartedAt: {
      type: Date,
      default: null,
    },
    previousCompletedAt: {
      type: Date,
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const assignmentHistorySchema = new mongoose.Schema(
  {
    technician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    technicianName: {
      type: String,
      default: '',
      trim: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    assignedByName: {
      type: String,
      default: '',
      trim: true,
    },
    assignedAt: {
      type: Date,
      default: Date.now,
    },
    reason: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const reportPublicationEventSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['GENERATED', 'PUBLISHED', 'UNPUBLISHED', 'AMENDED_AND_REPUBLISHED', 'REGENERATED', 'DOWNLOADED', 'PRINTED'],
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    performerName: {
      type: String,
      default: '',
      trim: true,
    },
    performerRole: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  { _id: true }
);

const reportAccessAuditSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['PREVIEW', 'DOWNLOAD', 'PRINT'],
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    userName: {
      type: String,
      default: '',
      trim: true,
    },
    userRole: {
      type: String,
      default: '',
      trim: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    ipAddress: {
      type: String,
      default: '',
      trim: true,
    },
    userAgent: {
      type: String,
      default: '',
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  { _id: true }
);

// Critical Findings - Communication, Read-back & Closed-loop Tracking
const criticalCommunicationSchema = new mongoose.Schema(
  {
    contactedPerson: {
      type: String,
      required: true,
      trim: true,
    },
    contactedDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    contactMethod: {
      type: String,
      enum: [
        'Phone / Verbal Call',
        'In-Person',
        'Secure Internal Communication',
        'Hospital Pager / Direct Line',
        'Other',
      ],
      default: 'Phone / Verbal Call',
    },
    communicatedAt: {
      type: Date,
      default: Date.now,
    },
    resultSummary: {
      type: String,
      default: '',
      trim: true,
    },
    readBackConfirmed: {
      type: Boolean,
      default: false,
    },
    readBackNotes: {
      type: String,
      default: '',
      trim: true,
    },
    communicatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    communicatedByName: {
      type: String,
      default: '',
      trim: true,
    },
    outcome: {
      type: String,
      enum: [
        'Successful Communication',
        'No Answer / Voicemail',
        'Call Dropped',
        'Doctor in Surgery / Busy',
        'Transferred / Alternate Contacted',
      ],
      default: 'Successful Communication',
    },
    followUpStatus: {
      type: String,
      default: 'Resolved',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

// Critical Findings - Multi-tier Escalation History
const criticalEscalationSchema = new mongoose.Schema(
  {
    level: {
      type: Number,
      default: 1,
    },
    escalatedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalatedToName: {
      type: String,
      default: '',
      trim: true,
    },
    escalatedToRole: {
      type: String,
      default: 'Department Head / Attending',
      trim: true,
    },
    escalatedAt: {
      type: Date,
      default: Date.now,
    },
    escalatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalatedByName: {
      type: String,
      default: '',
      trim: true,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    notificationSent: {
      type: Boolean,
      default: false,
    },
  },
  { _id: true }
);

// Critical Findings - Parameter Detection Snapshot
const criticalParameterSnapshotSchema = new mongoose.Schema(
  {
    parameter: {
      type: String,
      required: true,
      trim: true,
    },
    result: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      default: '',
      trim: true,
    },
    referenceRange: {
      type: String,
      default: '',
      trim: true,
    },
    criticalLow: {
      type: Number,
      default: null,
    },
    criticalHigh: {
      type: Number,
      default: null,
    },
    direction: {
      type: String,
      enum: ['High', 'Low', 'Critical', 'Abnormal'],
      default: 'Critical',
    },
    ruleSource: {
      type: String,
      default: 'Test Catalog: Critical Threshold',
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
    },
  },
  { _id: true }
);

// Critical Findings - Controlled Resolution & Closure
const criticalResolutionSchema = new mongoose.Schema(
  {
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedByName: {
      type: String,
      default: '',
      trim: true,
    },
    resolutionCategory: {
      type: String,
      enum: [
        'Clinical Action Initiated',
        'Medication Adjusted',
        'Patient Admitted / Transferred to ICU',
        'Patient Evaluated by Attending',
        'Result Recollected / Followed Up',
        'Amended - Verified Non-Critical',
        'Other',
      ],
      default: 'Clinical Action Initiated',
    },
    resolutionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    closureReason: {
      type: String,
      default: '',
      trim: true,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    closedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    closedByName: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: false }
);

// Critical Findings - Acknowledgment Log
const criticalAcknowledgmentSchema = new mongoose.Schema(
  {
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    acknowledgedByName: {
      type: String,
      default: '',
      trim: true,
    },
    acknowledgedByRole: {
      type: String,
      default: 'Staff',
      trim: true,
    },
    acknowledgedAt: {
      type: Date,
      default: Date.now,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
  },
  { _id: true }
);

const labReportSchema = new mongoose.Schema(
  {
    requestId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    processingId: {
      type: String,
      sparse: true,
      trim: true,
      index: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
      index: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Ordering doctor is required'],
      index: true,
    },
    department: {
      type: String,
      default: 'General OPD',
      trim: true,
    },
    testCode: {
      type: String,
      trim: true,
      uppercase: true,
      default: '',
    },
    testName: {
      type: String,
      required: [true, 'Test name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ['Hematology', 'Biochemistry', 'Microbiology', 'Immunology', 'Pathology', 'Urinalysis', 'General'],
      default: 'General',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Routine', 'Urgent', 'STAT'],
      default: 'Routine',
      index: true,
    },
    clinicalNotes: {
      type: String,
      default: '',
      trim: true,
    },
    testDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: [
        'Pending',
        'Accepted',
        'Sample Pending',
        'Sample Collected',
        'Sample Handed Over',
        'Received',
        'Processing',
        'On Hold',
        'Processing Completed',
        'Result Pending',
        'Awaiting Verification',
        'Under Review',
        'Returned for Correction',
        'Verified',
        'Completed',
        'Cancelled',
        'Rejected',
        'Recollection Required',
        'Ordered', // Legacy support
      ],
      default: 'Pending',
      index: true,
    },

    // Technician Assignment
    assignedTechnician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    isDraft: {
      type: Boolean,
      default: false,
      index: true,
    },
    
    // Sample Specimen Information
    sampleId: {
      type: String,
      sparse: true,
      trim: true,
      index: true,
    },
    sampleType: {
      type: String,
      default: 'Blood (Whole)',
      trim: true,
    },
    sampleContainer: {
      type: String,
      default: 'EDTA Vacutainer (Lavender)',
      trim: true,
    },
    sampleCondition: {
      type: String,
      enum: [
        'Acceptable',
        'Hemolyzed',
        'Lipemic',
        'Clotted',
        'Insufficient Volume',
        'Contaminated',
        'Improper Container',
        'Leaking Container',
        'Mislabeled',
        'Rejected',
        'Other',
      ],
      default: 'Acceptable',
    },
    sampleQuantity: {
      type: String,
      default: '1 tube (3.5 mL)',
      trim: true,
    },
    currentLocation: {
      type: String,
      default: 'Phlebotomy / OPD Collection',
      trim: true,
    },
    sampleCollectedAt: {
      type: Date,
      default: null,
    },
    collectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    handoverAt: {
      type: Date,
      default: null,
    },
    handedOverBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sampleReceivedAt: {
      type: Date,
      default: null,
    },
    receivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sampleVerifiedAt: {
      type: Date,
      default: null,
    },
    sampleVerifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    recollectionLinkedFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LabReport',
      default: null,
    },
    collectionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },

    // Chain of Custody & Audit Tracking Timeline
    trackingHistory: [sampleTimelineEventSchema],

    // Processing Tracking
    processingStartedAt: {
      type: Date,
      default: null,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processingCompletedAt: {
      type: Date,
      default: null,
    },
    processingNotes: {
      type: String,
      default: '',
      trim: true,
    },
    processingStatus: {
      type: String,
      enum: [
        'Awaiting Processing',
        'Assigned',
        'In Progress',
        'On Hold',
        'Processing Completed',
        'Awaiting Result Entry',
        'Completed',
      ],
      default: 'Awaiting Processing',
      index: true,
    },
    processingHoldReason: {
      type: String,
      default: '',
      trim: true,
    },
    processingHoldAt: {
      type: Date,
      default: null,
    },
    processingHoldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processingHoldByName: {
      type: String,
      default: '',
      trim: true,
    },
    processingResumedAt: {
      type: Date,
      default: null,
    },
    processingResumedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processingResumedByName: {
      type: String,
      default: '',
      trim: true,
    },
    processingResumeNotes: {
      type: String,
      default: '',
      trim: true,
    },
    analyzerName: {
      type: String,
      default: '',
      trim: true,
    },
    analyzerModel: {
      type: String,
      default: '',
      trim: true,
    },
    reagentLot: {
      type: String,
      default: '',
      trim: true,
    },
    calibrationVerified: {
      type: Boolean,
      default: false,
    },
    delayReason: {
      type: String,
      default: '',
      trim: true,
    },
    delayNotes: {
      type: String,
      default: '',
      trim: true,
    },
    processingExceptions: [processingExceptionSchema],
    reprocessingHistory: [reprocessingHistorySchema],
    assignmentHistory: [assignmentHistorySchema],

    // Results & Parameters
    results: [labResultParameterSchema],
    resultsEnteredAt: {
      type: Date,
      default: null,
    },
    resultsEnteredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    technicianNotes: {
      type: String,
      default: '',
      trim: true,
    },

    // Critical Value Alerts & Closed-Loop Protocol
    criticalAlertId: {
      type: String,
      sparse: true,
      trim: true,
      index: true,
    },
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
    criticalDetectedAt: {
      type: Date,
      default: null,
      index: true,
    },
    criticalDetectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    criticalParameters: [criticalParameterSnapshotSchema],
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
      index: true,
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
    criticalNotes: {
      type: String,
      default: '',
      trim: true,
    },
    criticalAcknowledgments: [criticalAcknowledgmentSchema],
    communicationStatus: {
      type: String,
      enum: ['Pending', 'In Progress', 'Completed', 'Failed Attempt'],
      default: 'Pending',
      index: true,
    },
    criticalCommunications: [criticalCommunicationSchema],
    escalationStatus: {
      type: String,
      enum: ['Not Escalated', 'Escalated', 'Level 1 Escalated', 'Level 2 Escalated'],
      default: 'Not Escalated',
      index: true,
    },
    criticalEscalations: [criticalEscalationSchema],
    dueTime: {
      type: Date,
      default: null,
    },
    isOverdue: {
      type: Boolean,
      default: false,
      index: true,
    },
    criticalResolution: criticalResolutionSchema,
    alertStatus: {
      type: String,
      enum: [
        'New',
        'Notification Pending',
        'Notified',
        'Acknowledged',
        'Communication In Progress',
        'Escalated',
        'Resolved',
        'Closed',
      ],
      default: 'New',
      index: true,
    },
    escalatedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    escalationNotes: {
      type: String,
      default: '',
      trim: true,
    },

    // Clinical Verification & Sign-off
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    verificationNotes: {
      type: String,
      default: '',
      trim: true,
    },
    returnedAt: {
      type: Date,
      default: null,
    },
    returnedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    returnReason: {
      type: String,
      default: '',
      trim: true,
    },
    rejectedAt: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectionReason: {
      type: String,
      default: '',
      trim: true,
    },
    version: {
      type: Number,
      default: 1,
    },
    verificationHistory: [verificationHistoryEventSchema],
    amendmentHistory: [amendmentRecordSchema],

    // Billing Integration
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null,
    },
    billingStatus: {
      type: String,
      enum: ['Unbilled', 'Pending', 'Paid', 'Waived'],
      default: 'Pending',
    },
    price: {
      type: Number,
      default: 0,
    },

    notes: {
      type: String,
      trim: true,
      default: '',
    },
    documentUrl: {
      type: String,
      default: '',
    },

    // Report Publication & Digital Documents
    reportNumber: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      index: true,
    },
    reportStatus: {
      type: String,
      enum: [
        'Eligible',
        'Generated',
        'Awaiting Publication',
        'Published',
        'Amended',
        'Failed',
      ],
      default: 'Eligible',
      index: true,
    },
    isPublished: {
      type: Boolean,
      default: false,
      index: true,
    },
    publishedAt: {
      type: Date,
      default: null,
      index: true,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    publishedByName: {
      type: String,
      default: '',
      trim: true,
    },
    generatedAt: {
      type: Date,
      default: null,
    },
    generatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    generatedByName: {
      type: String,
      default: '',
      trim: true,
    },
    generationStatus: {
      type: String,
      enum: ['Pending', 'Generated', 'Failed'],
      default: 'Pending',
    },
    generationFailureReason: {
      type: String,
      default: '',
      trim: true,
    },
    reportFileKey: {
      type: String,
      default: '',
      trim: true,
    },
    publicationHistory: [reportPublicationEventSchema],
    accessAudit: [reportAccessAuditSchema],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Auto-assign human-readable requestId, processingId, and reportNumber if not provided
labReportSchema.pre('save', function () {
  if (!this.requestId) {
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    this.requestId = `LR-${new Date().getFullYear()}-${randomHex}`;
  }
  if (!this.processingId && (this.sampleId || this.sampleReceivedAt || this.processingStartedAt || ['Accepted', 'Received', 'Processing', 'On Hold', 'Processing Completed', 'Result Pending', 'Verified', 'Completed'].includes(this.status))) {
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    this.processingId = `PRC-${new Date().getFullYear()}-${randomHex}`;
  }
  if (!this.reportNumber && (this.status === 'Verified' || this.reportStatus === 'Generated' || this.reportStatus === 'Published' || this.isPublished)) {
    const randomHex = Math.floor(1000 + Math.random() * 9000);
    this.reportNumber = `REP-${new Date().getFullYear()}-${randomHex}`;
  }
});

labReportSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('LabReport', labReportSchema);

