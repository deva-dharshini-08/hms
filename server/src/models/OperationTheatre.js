/**
 * Operation Theatre (OT) Model
 * 
 * Manages hospital operating rooms, surgical suites, equipment availability,
 * current occupancy, maintenance schedules, and capabilities.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const operationTheatreSchema = new mongoose.Schema(
  {
    theatreId: {
      type: String,
      required: [true, 'Theatre ID code is required'],
      trim: true,
      uppercase: true, // e.g. "OT-01", "OT-02"
    },
    name: {
      type: String,
      required: [true, 'Operation theatre name is required'],
      trim: true, // e.g. "OT 1 - Major General & Trauma Suite"
    },
    theatreType: {
      type: String,
      enum: ['Major', 'Minor', 'Emergency', 'Cardiac', 'Orthopedic', 'Neuro', 'Robotic', 'Ophthalmic', 'Day Care', 'Hybrid'],
      default: 'Major',
    },
    floor: {
      type: String,
      default: '2nd Floor, Surgical Block',
      trim: true,
    },
    roomNumber: {
      type: String,
      default: '',
      trim: true,
    },
    department: {
      type: String,
      default: 'General Surgery',
      trim: true,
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
    status: {
      type: String,
      enum: ['available', 'reserved', 'occupied', 'cleaning', 'maintenance', 'out_of_service', 'pending_inspection', 'temporarily_unavailable'],
      default: 'available',
      index: true,
    },
    occupancyStatus: {
      type: String,
      enum: ['vacant', 'occupied', 'reserved'],
      default: 'vacant',
      index: true,
    },
    capabilities: [
      {
        type: String,
        trim: true, // e.g. "Laparoscopy", "C-Arm Fluoroscopy", "Heart-Lung Machine", "HEPA Filtration", "Laminar Flow"
      },
    ],
    currentOccupancy: {
      surgery: { type: mongoose.Schema.Types.ObjectId, ref: 'Surgery', default: null },
      surgeryBookingId: { type: String, default: '' },
      patientId: { type: String, default: '' },
      patientName: { type: String, default: '' },
      patientMrn: { type: String, default: '' },
      procedureName: { type: String, default: '' },
      surgeonName: { type: String, default: '' },
      anesthetistName: { type: String, default: '' },
      scrubNurseName: { type: String, default: '' },
      startTime: { type: Date, default: null },
      expectedEndTime: { type: Date, default: null },
      actualReleaseTime: { type: Date, default: null },
    },
    turnaroundTimeMinutes: {
      type: Number,
      default: 30, // Standard time needed for cleaning & turnover between procedures
      min: 15,
      max: 120,
    },
    lastCleanedAt: {
      type: Date,
      default: Date.now,
    },
    cleaningDetails: {
      status: {
        type: String,
        enum: ['not_required', 'pending', 'in_progress', 'completed', 'verification_pending', 'failed'],
        default: 'completed',
      },
      assignedStaff: { type: String, default: '' },
      assignedStaffId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      startedAt: { type: Date, default: null },
      completedAt: { type: Date, default: null },
      verifiedAt: { type: Date, default: null },
      verifiedBy: { type: String, default: '' },
      notes: { type: String, default: '' },
      checklist: [
        {
          task: { type: String, required: true },
          isCompleted: { type: Boolean, default: false },
        },
      ],
    },
    safetyInspection: {
      status: { type: String, enum: ['passed', 'pending', 'failed'], default: 'passed' },
      lastInspectedAt: { type: Date, default: Date.now },
      inspectedBy: { type: String, default: 'Clinical Engineering' },
      checklist: [
        {
          item: { type: String, required: true },
          passed: { type: Boolean, default: true },
        },
      ],
      notes: { type: String, default: '' },
    },
    maintenanceHistory: [
      {
        requestId: { type: String, default: '' },
        issueCategory: { type: String, default: 'General' },
        description: { type: String, required: true },
        priority: { type: String, enum: ['low', 'medium', 'high', 'critical'], default: 'medium' },
        reportedBy: { type: String, default: '' },
        reportedAt: { type: Date, default: Date.now },
        assignedTechnician: { type: String, default: '' },
        status: { type: String, enum: ['open', 'in_progress', 'resolved', 'pending_inspection'], default: 'open' },
        resolutionNotes: { type: String, default: '' },
        resolvedAt: { type: Date, default: null },
        inspectedAt: { type: Date, default: null },
        inspectedBy: { type: String, default: '' },
      },
    ],
    statusHistory: [
      {
        fromStatus: { type: String, default: '' },
        toStatus: { type: String, required: true },
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changerName: { type: String, default: '' },
        reason: { type: String, default: '' },
      },
    ],
    nextScheduledMaintenance: {
      type: Date,
      default: null,
    },
    maintenanceNotes: {
      type: String,
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

operationTheatreSchema.virtual('theatreCode').get(function () {
  return this.theatreId;
});

operationTheatreSchema.index({ hospital: 1, hospitalBranch: 1, status: 1 });
operationTheatreSchema.index({ hospital: 1, occupancyStatus: 1 });
operationTheatreSchema.index({ hospital: 1, 'cleaningDetails.status': 1 });
operationTheatreSchema.index({ hospital: 1, theatreId: 1 }, { unique: true });

operationTheatreSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('OperationTheatre', operationTheatreSchema);
