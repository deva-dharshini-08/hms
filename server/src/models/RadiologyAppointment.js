/**
 * Radiology Appointment Model
 * 
 * Manages diagnostic imaging appointments, multi-modality scheduling slots,
 * resource allocations (technician, radiologist, room, equipment), confirmation,
 * rescheduling lineage, waiting-list management, and appointment audit trails.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const radiologyAppointmentSchema = new mongoose.Schema(
  {
    appointmentId: {
      type: String,
      unique: true,
      required: true,
      index: true,
      trim: true,
    },
    // Linked imaging referral request
    request: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyReport',
      required: [true, 'Imaging request reference is required'],
      index: true,
    },
    requestId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    // Patient Details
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
    // Requesting Physician
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    doctorName: {
      type: String,
      default: '',
      trim: true,
    },
    // Multi-tenant Scoping
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      index: true,
    },
    // Procedure & Modality Details
    modality: {
      type: String,
      required: [true, 'Modality is required'],
      trim: true,
      index: true,
    },
    procedure: {
      type: String,
      required: [true, 'Procedure name is required'],
      trim: true,
    },
    bodyPart: {
      type: String,
      default: 'General',
      trim: true,
    },
    priority: {
      type: String,
      enum: ['Routine', 'Urgent', 'STAT', 'Emergency', 'routine', 'urgent', 'stat', 'emergency'],
      default: 'Routine',
      index: true,
    },
    // Appointment Timing & Duration
    appointmentDate: {
      type: Date,
      required: true,
      index: true,
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      trim: true,
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      trim: true,
    },
    duration: {
      type: Number,
      default: 30, // in minutes
    },
    // Resource Allocations
    room: {
      type: String,
      default: 'Imaging Suite 1',
      trim: true,
      index: true,
    },
    equipment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyEquipment',
      default: null,
      index: true,
    },
    equipmentName: {
      type: String,
      default: '',
      trim: true,
    },
    assignedTechnician: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    assignedRadiologist: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    // Status & Confirmation Lifecycle
    status: {
      type: String,
      enum: [
        'Pending Confirmation',
        'Confirmed',
        'Checked In',
        'In Progress',
        'Completed',
        'Rescheduled',
        'Cancelled',
        'No Show',
        'Waiting List',
      ],
      default: 'Confirmed',
      index: true,
    },
    confirmationStatus: {
      type: String,
      enum: ['Pending', 'Confirmed', 'Rejected'],
      default: 'Confirmed',
      index: true,
    },
    confirmedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    confirmedAt: {
      type: Date,
      default: null,
    },
    checkInTime: {
      type: Date,
      default: null,
    },
    // Clinical & Dispatch notes
    schedulingNotes: {
      type: String,
      default: '',
      trim: true,
    },
    preparationInstructions: {
      type: String,
      default: '',
      trim: true,
    },
    // Cancellation Details
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    // Rescheduling Lineage
    rescheduledFrom: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyAppointment',
      default: null,
    },
    rescheduledTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyAppointment',
      default: null,
    },
    rescheduleReason: {
      type: String,
      default: '',
      trim: true,
    },
    rescheduledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rescheduledAt: {
      type: Date,
      default: null,
    },
    // Waiting List Tracking
    isWaitingList: {
      type: Boolean,
      default: false,
      index: true,
    },
    preferredDate: {
      type: Date,
      default: null,
    },
    preferredTimeWindow: {
      type: String,
      default: '',
      trim: true,
    },
    waitingListNotes: {
      type: String,
      default: '',
      trim: true,
    },
    // Reminders & Notifications
    reminderSent: {
      type: Boolean,
      default: false,
    },
    reminderSentAt: {
      type: Date,
      default: null,
    },
    reminders: [
      {
        channel: { type: String, enum: ['in-app', 'email', 'sms'], default: 'in-app' },
        sentAt: { type: Date, default: Date.now },
        status: { type: String, default: 'DELIVERED' },
        recipient: { type: String, default: '' },
      },
    ],
    // Audit History Timeline
    history: [
      {
        action: { type: String, required: true },
        status: { type: String, required: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changedByName: { type: String, default: '' },
        timestamp: { type: Date, default: Date.now },
        notes: { type: String, default: '' },
        reason: { type: String, default: '' },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Compound indexes for conflict check performance & reporting
radiologyAppointmentSchema.index({ appointmentDate: 1, startTime: 1, room: 1 });
radiologyAppointmentSchema.index({ appointmentDate: 1, startTime: 1, equipment: 1 });
radiologyAppointmentSchema.index({ appointmentDate: 1, startTime: 1, assignedTechnician: 1 });
radiologyAppointmentSchema.index({ appointmentDate: 1, startTime: 1, assignedRadiologist: 1 });
radiologyAppointmentSchema.index({ hospital: 1, hospitalBranch: 1, status: 1 });
radiologyAppointmentSchema.index({ request: 1, status: 1 });

radiologyAppointmentSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('RadiologyAppointment', radiologyAppointmentSchema);

