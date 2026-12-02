/**
 * Appointment Model
 * 
 * Manages clinical outpatient and specialist consultations between patients and doctors.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const appointmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
      index: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Doctor reference is required'],
      index: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
    },
    appointmentDate: {
      type: Date,
      required: [true, 'Appointment date is required'],
    },
    appointmentTime: {
      type: String,
      required: [true, 'Appointment time is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: [
        'Pending',
        'Confirmed',
        'Registered',
        'Waiting',
        'Checked In',
        'In-Progress',
        'Completed',
        'Checked Out',
        'Cancelled',
        'Rescheduled',
        'No Show',
        'Waiting List',
      ],
      default: 'Pending',
      index: true,
    },
    checkInStatus: {
      type: String,
      enum: ['Not Arrived', 'Checked In', 'Checked Out'],
      default: 'Not Arrived',
      index: true,
    },
    visitType: {
      type: String,
      enum: ['Appointment', 'Walk-In', 'Emergency', 'Follow-up', 'Consultation', 'Routine Checkup', 'General OPD'],
      default: 'Appointment',
      index: true,
    },
    emergencyReason: {
      type: String,
      default: '',
      trim: true,
    },
    checkOutTime: {
      type: Date,
      default: null,
    },
    checkedInBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    checkedOutBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    checkOutNotes: {
      type: String,
      default: '',
      trim: true,
    },
    billingStatus: {
      type: String,
      enum: ['Paid', 'Pending', 'Unbilled', 'Waived', 'Insurance Pending'],
      default: 'Unbilled',
      index: true,
    },
    reason: {
      type: String,
      required: [true, 'Reason for visit is required'],
      trim: true,
      maxlength: [500, 'Reason cannot exceed 500 characters'],
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    cancellationReason: {
      type: String,
      trim: true,
      default: '',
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
    bookingSource: {
      type: String,
      default: 'Front Desk',
      trim: true,
    },
    durationMinutes: {
      type: Number,
      default: 30,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
    },
    checkInTime: {
      type: Date,
      default: null,
    },
    opdToken: {
      type: String,
      default: '',
      trim: true,
    },
    rescheduledHistory: [
      {
        previousDate: { type: Date, required: true },
        previousTime: { type: String, required: true },
        rescheduledAt: { type: Date, default: Date.now },
        rescheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        reason: { type: String, default: '' },
      },
    ],
    isRecurring: {
      type: Boolean,
      default: false,
    },
    recurrenceSeriesId: {
      type: String,
      default: '',
    },
    isWaitingList: {
      type: Boolean,
      default: false,
    },
    waitingListNotes: {
      type: String,
      default: '',
    },
    preferredDate: {
      type: Date,
      default: null,
    },
    preferredTimeRange: {
      type: String,
      default: '',
    },
    consultationFee: {
      type: Number,
      default: 50,
    },
    appointmentType: {
      type: String,
      enum: ['Consultation', 'Follow-up', 'Emergency', 'Routine Checkup', 'General OPD'],
      default: 'Consultation',
      index: true,
    },
    followUpType: {
      type: String,
      enum: ['In-Person', 'Teleconsultation', 'Home Visit'],
      default: 'In-Person',
    },
    priority: {
      type: String,
      enum: ['Normal', 'Urgent', 'High', 'Emergency'],
      default: 'Normal',
      index: true,
    },
    // Dedicated Queue & Token Lifecycle Fields (persisted in DB)
    queueStatus: {
      type: String,
      enum: ['Waiting', 'Called', 'Serving', 'In Consultation', 'Completed', 'Skipped', 'On Hold', 'Cancelled'],
      default: 'Waiting',
      index: true,
    },
    calledAt: {
      type: Date,
      default: null,
    },
    calledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    servingStartedAt: {
      type: Date,
      default: null,
    },
    servingCompletedAt: {
      type: Date,
      default: null,
    },
    skipReason: {
      type: String,
      default: '',
      trim: true,
    },
    holdReason: {
      type: String,
      default: '',
      trim: true,
    },
    estimatedWaitMinutes: {
      type: Number,
      default: 0,
    },
    relatedConsultation: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'MedicalRecord',
      default: null,
      index: true,
    },
    reminderSent: {
      type: Boolean,
      default: false,
    },
    reminderSentAt: {
      type: Date,
      default: null,
    },
    // Dedicated OPD Registration & Outpatient Visit Fields
    opdVisitId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    registrationType: {
      type: String,
      enum: ['Appointment', 'Walk-In', 'Emergency'],
      default: 'Walk-In',
      index: true,
    },
    registrationDate: {
      type: Date,
      default: null,
      index: true,
    },
    registeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    admittedToIpd: {
      type: Boolean,
      default: false,
    },
    ipdAdmissionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Index to prevent double booking on the same doctor, date, and time slot
appointmentSchema.index(
  { doctor: 1, appointmentDate: 1, appointmentTime: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $in: ['Pending', 'Confirmed'] } },
  }
);

// Indexes for high-performance Queue & Token lookups
appointmentSchema.index({ appointmentDate: 1, department: 1, doctor: 1, queueStatus: 1 });
appointmentSchema.index({ opdToken: 1, appointmentDate: 1 });
appointmentSchema.index({ registrationDate: -1, department: 1 });

appointmentSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Appointment', appointmentSchema);
