/**
 * Radiology Equipment Model
 * 
 * Tracks imaging equipment availability, maintenance schedules, and status.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const radiologyEquipmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Equipment name is required'],
      trim: true,
    },
    modality: {
      type: String,
      enum: ['X-Ray', 'CT Scan', 'MRI', 'Ultrasound', 'Mammography', 'PET Scan', 'Fluoroscopy', 'PET-CT'],
      required: [true, 'Modality is required'],
      index: true,
    },
    room: {
      type: String,
      default: '',
      trim: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      index: true,
      default: null,
    },
    hospitalBranch: {
      type: String,
      trim: true,
      default: '',
    },
    manufacturer: {
      type: String,
      default: '',
      trim: true,
    },
    model: {
      type: String,
      default: '',
      trim: true,
    },
    status: {
      type: String,
      enum: ['Available', 'In Use', 'Maintenance', 'Out of Service'],
      default: 'Available',
      index: true,
    },
    maintenanceSchedule: {
      type: String,
      default: '',
      trim: true,
    },
    lastMaintenanceDate: {
      type: Date,
      default: null,
    },
    nextMaintenanceDate: {
      type: Date,
      default: null,
    },
    notes: {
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

radiologyEquipmentSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('RadiologyEquipment', radiologyEquipmentSchema);
