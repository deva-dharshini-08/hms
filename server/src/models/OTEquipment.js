/**
 * OT Equipment Model
 * 
 * Manages specialized operation theatre surgical towers, monitors, workstations,
 * fluoroscopy C-arms, laser systems, and their maintenance cycles.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const otEquipmentSchema = new mongoose.Schema(
  {
    equipmentId: {
      type: String,
      required: [true, 'Equipment ID is required'],
      trim: true,
      uppercase: true, // e.g. "EQ-OT-001"
    },
    name: {
      type: String,
      required: [true, 'Equipment name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ['Anesthesia', 'Imaging', 'Electrosurgical', 'Endoscopy', 'Monitoring', 'Surgical Table', 'Sterilization', 'Robotic', 'Life Support', 'Other'],
      default: 'Surgical Table',
    },
    operationTheatre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OperationTheatre',
      default: null,
      index: true,
    },
    theatreName: {
      type: String,
      default: 'General OT Pool',
      trim: true,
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
      enum: ['available', 'in_use', 'maintenance', 'calibration_due', 'faulty'],
      default: 'available',
      index: true,
    },
    serialNumber: {
      type: String,
      default: '',
      trim: true,
    },
    manufacturer: {
      type: String,
      default: '',
      trim: true,
    },
    modelNumber: {
      type: String,
      default: '',
      trim: true,
    },
    lastServiceDate: {
      type: Date,
      default: Date.now,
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
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

otEquipmentSchema.index({ hospital: 1, hospitalBranch: 1, status: 1 });
otEquipmentSchema.index({ hospital: 1, equipmentId: 1 }, { unique: true });

otEquipmentSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('OTEquipment', otEquipmentSchema);

