/**
 * Nurse Fluid Balance (I/O) Log Model
 *
 * Persists 24-hour intake and output clinical fluid entries recorded by nursing staff.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const nurseFluidLogSchema = new mongoose.Schema(
  {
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
      trim: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      index: true,
    },
    type: {
      type: String,
      enum: ['Intake', 'Output'],
      required: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
    },
    volume: {
      type: Number,
      required: true,
      min: 1,
      max: 10000,
    },
    indication: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    nurseName: {
      type: String,
      default: 'Staff Nurse, RN',
      trim: true,
    },
    recordedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  { timestamps: true }
);

nurseFluidLogSchema.index({ patientId: 1, recordedAt: -1 });

nurseFluidLogSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('NurseFluidLog', nurseFluidLogSchema);

