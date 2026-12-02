/**
 * Emergency Alert / Call Bell Model
 * 
 * Manages bedside call lights, bathroom pull cords, code blues,
 * telemetry alarms, critical vitals alerts, and urgent nursing interventions.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const alertActivitySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      required: true,
    },
    performedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    performedByName: {
      type: String,
      default: 'Staff Nurse',
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    note: {
      type: String,
      default: '',
    },
  },
  { _id: false }
);

const emergencyAlertSchema = new mongoose.Schema(
  {
    alertCode: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
      index: true,
    },
    room: {
      type: String,
      required: true,
      trim: true,
    },
    bed: {
      type: String,
      required: true,
      trim: true,
    },
    ward: {
      type: String,
      default: 'Ward 3A - Medical',
      trim: true,
      index: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    patientName: {
      type: String,
      default: '',
      trim: true,
    },
    patientId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
    },
    type: {
      type: String,
      enum: [
        'Bedside Call Light',
        'Room Call Bell',
        'Bathroom Pull Cord',
        'Code Blue',
        'Rapid Response',
        'Telemetry Alarm',
        'Staff Assist',
        'Clinical Telemetry Alert',
        'Emergency / Casualty Alert',
        'Critical Vitals Alert',
        'Physician Directive Alert',
        'Medication Safety Alert',
      ],
      default: 'Bedside Call Light',
      index: true,
    },
    category: {
      type: String,
      enum: [
        'Clinical Vitals',
        'Emergency/Casualty',
        'Physician Directive',
        'Medication Safety',
        'Care Checklist',
        'Bedside Call Light',
        'Security/Staff Assist',
      ],
      default: 'Bedside Call Light',
      index: true,
    },
    urgency: {
      type: String,
      enum: ['Normal', 'Urgent', 'Critical', 'Low', 'Medium', 'High'],
      default: 'Normal',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Critical', 'High', 'Urgent', 'Medium', 'Normal', 'Low'],
      default: 'Normal',
      index: true,
    },
    source: {
      type: String,
      default: 'Manual Console Trigger',
    },
    details: {
      type: String,
      default: 'Patient calling nursing station',
      trim: true,
    },
    sourceRecordId: {
      type: String,
      default: null,
    },
    sourceRecordType: {
      type: String,
      default: null,
    },
    responderNote: {
      type: String,
      default: '',
      trim: true,
    },
    inProgressNotes: {
      type: String,
      default: '',
      trim: true,
    },
    resolutionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['Active', 'Acknowledged', 'In Progress', 'Escalated', 'Resolved', 'Closed'],
      default: 'Active',
      index: true,
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedByName: {
      type: String,
      default: '',
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    inProgressBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    inProgressByName: {
      type: String,
      default: '',
    },
    inProgressAt: {
      type: Date,
      default: null,
    },
    escalatedTo: {
      type: String,
      default: null,
    },
    escalatedToRole: {
      type: String,
      default: null,
    },
    escalatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    escalatedByName: {
      type: String,
      default: '',
    },
    escalatedAt: {
      type: Date,
      default: null,
    },
    escalationReason: {
      type: String,
      default: '',
    },
    resolvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    resolvedByName: {
      type: String,
      default: '',
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdByName: {
      type: String,
      default: '',
    },
    activityHistory: [alertActivitySchema],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Pre-save hook: auto-generate alertCode and sync urgency/priority
emergencyAlertSchema.pre('save', function () {
  if (!this.alertCode) {
    const dStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.alertCode = `ALT-${dStr}-${rand}`;
  }

  // Synchronize urgency and priority if one is set
  if (this.urgency && !this.priority) {
    if (this.urgency === 'Normal') this.priority = 'Medium';
    else if (this.urgency === 'Urgent') this.priority = 'High';
    else this.priority = this.urgency;
  } else if (this.priority && !this.urgency) {
    if (this.priority === 'High') this.urgency = 'Urgent';
    else if (this.priority === 'Medium' || this.priority === 'Low') this.urgency = 'Normal';
    else this.urgency = this.priority;
  }
});

emergencyAlertSchema.index({ patientId: 1, status: 1, createdAt: -1 });
emergencyAlertSchema.index({ status: 1, createdAt: -1 });

emergencyAlertSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('EmergencyAlert', emergencyAlertSchema);
