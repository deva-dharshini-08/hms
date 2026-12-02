/**
 * Notification Model
 * 
 * Clinical, appointment, laboratory, and billing alerts delivered to patient accounts.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const deliveryAttemptSchema = new mongoose.Schema(
  {
    channel: {
      type: String,
      enum: ['in_app', 'email', 'sms', 'push'],
      default: 'in_app',
    },
    attemptedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['Sent', 'Delivered', 'Failed'],
      default: 'Delivered',
    },
    providerResponse: {
      type: String,
      default: '',
      trim: true,
    },
    error: {
      type: String,
      default: '',
      trim: true,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
  },
  { _id: true }
);

const notificationSchema = new mongoose.Schema(
  {
    notificationId: {
      type: String,
      sparse: true,
      trim: true,
      index: true,
    },
    recipient: {
      type: mongoose.Schema.Types.Mixed,
      ref: 'User',
      required: [true, 'Recipient reference is required'],
      index: true,
    },
    recipientName: {
      type: String,
      default: '',
      trim: true,
    },
    recipientRole: {
      type: String,
      default: 'Staff',
      trim: true,
    },
    sender: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    senderName: {
      type: String,
      default: 'System Notification Service',
      trim: true,
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
    },
    type: {
      type: String,
      default: 'system',
      index: true,
    },
    category: {
      type: String,
      default: 'general',
      index: true,
    },
    module: {
      type: String,
      default: null,
      index: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
      index: true,
    },
    channel: {
      type: String,
      enum: ['in_app', 'email', 'sms', 'push'],
      default: 'in_app',
      index: true,
    },
    channels: {
      type: [String],
      default: ['in_app'],
    },
    deliveryStatus: {
      type: String,
      enum: ['Pending', 'Queued', 'Processing', 'Sent', 'Delivered', 'Failed', 'Cancelled'],
      default: 'Delivered',
      index: true,
    },
    deliveryAttempts: [deliveryAttemptSchema],
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    patientName: {
      type: String,
      default: '',
      trim: true,
    },
    patientMrn: {
      type: String,
      default: '',
      trim: true,
    },
    labReport: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'LabReport',
      default: null,
      index: true,
    },
    metadata: {
      requestId: { type: String, default: '' },
      sampleId: { type: String, default: '' },
      testName: { type: String, default: '' },
      criticalValue: { type: String, default: '' },
      doctorName: { type: String, default: '' },
      failureReason: { type: String, default: '' },
      link: { type: String, default: '' },
      parameters: { type: Array, default: [] },
    },
    scheduledFor: {
      type: Date,
      default: null,
    },
    actionRequired: {
      type: Boolean,
      default: false,
      index: true,
    },
    actionType: {
      type: String,
      default: '',
      trim: true,
    },
    actionTaken: {
      type: Boolean,
      default: false,
    },
    link: {
      type: String,
      default: null,
    },
    relatedId: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    referenceId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    actionTab: {
      type: String,
      default: '',
      trim: true,
    },
    isImportant: {
      type: Boolean,
      default: false,
      index: true,
    },
    isArchived: {
      type: Boolean,
      default: false,
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      index: true,
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
      index: true,
    },
    templateCode: {
      type: String,
      default: '',
      trim: true,
    },
    retryCount: {
      type: Number,
      default: 0,
    },
    maxRetries: {
      type: Number,
      default: 3,
    },
    failureReason: {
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

notificationSchema.index({ recipient: 1, isRead: 1, createdAt: -1 });

notificationSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Notification', notificationSchema);
