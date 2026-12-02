/**
 * Nurse Vital Sign Model
 * 
 * Clinical observations recorded by registered nurses:
 * BP, HR, SpO2, Temperature, Respiratory Rate, Blood Glucose, Pain Score.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const nurseVitalSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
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
    roomBed: {
      type: String,
      default: '',
    },
    bp: {
      type: String,
      required: true,
      trim: true,
    },
    hr: {
      type: Number,
      required: true,
    },
    spo2: {
      type: Number,
      required: true,
    },
    temp: {
      type: String,
      required: true,
    },
    rr: {
      type: Number,
      default: 16,
    },
    glucose: {
      type: Number,
      default: 100,
    },
    painScore: {
      type: String,
      default: '0/10',
    },
    height: {
      type: String,
      default: '',
    },
    weight: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      default: '',
    },
    isAlert: {
      type: Boolean,
      default: false,
      index: true,
    },
    alertType: {
      type: String,
      default: '',
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    nurseName: {
      type: String,
      default: 'Staff Nurse, RN',
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

nurseVitalSchema.index({ patientId: 1, recordedAt: -1 });
nurseVitalSchema.index({ isAlert: 1, recordedAt: -1 });

nurseVitalSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('NurseVital', nurseVitalSchema);
