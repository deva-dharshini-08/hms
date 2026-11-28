/**
 * OT Setting Model
 * 
 * Manages institutional Operation Theatre operational parameters,
 * default turnaround times, emergency slot reservations, and alert thresholds.
 */

const mongoose = require('mongoose');

const otSettingSchema = new mongoose.Schema(
  {
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: true,
      unique: true,
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
    },
    defaultTurnaroundMinutes: {
      type: Number,
      default: 30,
      min: 15,
      max: 120,
    },
    emergencyHoldTheatres: [
      {
        type: String,
        trim: true, // e.g. "OT-04"
      },
    ],
    operatingHours: {
      standardStart: { type: String, default: '08:00 AM' },
      standardEnd: { type: String, default: '08:00 PM' },
      emergency24x7: { type: Boolean, default: true },
    },
    checklistPolicies: {
      requireConsentBeforeTransfer: { type: Boolean, default: true },
      requireAnesthesiaClearance: { type: Boolean, default: true },
      requireEquipmentConfirmation: { type: Boolean, default: true },
    },
    alerts: {
      notifyOnBookingConflict: { type: Boolean, default: true },
      notifyOnStaffConflict: { type: Boolean, default: true },
      notifyOnLowConsumables: { type: Boolean, default: true },
      notifyOnProcedureStarted: { type: Boolean, default: true },
      notifyOnProcedureCompleted: { type: Boolean, default: true },
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('OTSetting', otSettingSchema);

