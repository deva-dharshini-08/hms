/**
 * FaceTemplate Model
 *
 * Stores AES-256-GCM encrypted facial descriptor templates (never raw photos/video),
 * informed biometric consent metadata, non-biometric exception status, and audit history.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const faceTemplateSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: true,
      index: true,
    },
    encryptedDescriptor: {
      type: String,
      default: '',
    },
    iv: {
      type: String,
      default: '',
    },
    authTag: {
      type: String,
      default: '',
    },
    descriptorLength: {
      type: Number,
      default: 0,
    },
    templateVersion: {
      type: String,
      default: 'vladmandic-face-api-1.7.15:ssd_mobilenetv1+landmark68+resnet34_128d',
    },
    consentGiven: {
      type: Boolean,
      required: true,
      default: false,
    },
    consentGivenAt: {
      type: Date,
      default: null,
    },
    consentTextVersion: {
      type: String,
      default: 'v1.0',
    },
    status: {
      type: String,
      enum: ['active', 'revoked', 'exception_approved'],
      default: 'active',
      index: true,
    },
    nonBiometricException: {
      status: {
        type: String,
        enum: ['none', 'pending', 'approved', 'rejected'],
        default: 'none',
      },
      reason: { type: String, default: '', trim: true },
      requestedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      reviewerRemarks: { type: String, default: '', trim: true },
    },
    lastVerifiedAt: {
      type: Date,
      default: null,
    },
    enrollmentHistory: [
      {
        action: {
          type: String,
          enum: ['enroll', 're_enroll', 'delete', 'exception_request', 'exception_approve', 'exception_reject'],
          required: true,
        },
        performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        performedAt: { type: Date, default: Date.now },
        notes: { type: String, default: '' },
      },
    ],
  },
  {
    timestamps: true,
  }
);

faceTemplateSchema.index({ hospital: 1, status: 1 });
faceTemplateSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('FaceTemplate', faceTemplateSchema);
