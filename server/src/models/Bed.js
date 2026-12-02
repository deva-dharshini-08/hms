/**
 * Bed Model
 * 
 * Manages hospital inpatient beds, wards, rooms, categories,
 * real-time availability states, and current patient/admission mapping.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const bedSchema = new mongoose.Schema(
  {
    bedNumber: {
      type: String,
      required: [true, 'Bed number is required'],
      trim: true,
    },
    room: {
      type: String,
      required: [true, 'Room number is required'],
      trim: true,
    },
    ward: {
      type: String,
      required: [true, 'Ward name is required'],
      trim: true,
      index: true,
    },
    floor: {
      type: String,
      default: '1st Floor',
      trim: true,
    },
    type: {
      type: String,
      enum: ['Standard', 'Semi-Private', 'Private', 'Deluxe', 'Critical Care', 'ICU', 'Emergency', 'PACU', 'Recovery'],
      default: 'Standard',
      index: true,
    },
    status: {
      type: String,
      enum: ['Available', 'Reserved', 'Occupied', 'Cleaning', 'Maintenance'],
      default: 'Available',
      index: true,
    },
    currentPatient: {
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
    patientId: {
      type: String,
      default: '',
      trim: true,
    },
    currentAdmission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
      index: true,
    },
    attendingDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    doctorName: {
      type: String,
      default: '',
      trim: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      index: true,
      trim: true,
    },
    dailyRate: {
      type: Number,
      default: 1500,
    },
    lastSanitizedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to ensure uniqueness of bedNumber within a room, ward, and branch
bedSchema.index({ ward: 1, room: 1, bedNumber: 1, hospitalBranch: 1 }, { unique: true });

bedSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Bed', bedSchema);

