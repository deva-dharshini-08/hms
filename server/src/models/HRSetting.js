/**
 * HRSetting Model
 * 
 * Manages institutional HR operational configurations, attendance thresholds,
 * leave policies, working hours, and payroll schedules.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const hrSettingSchema = new mongoose.Schema(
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
    workHoursPerDay: {
      type: Number,
      default: 8,
      min: 4,
      max: 16,
    },
    lateGracePeriodMinutes: {
      type: Number,
      default: 15,
      min: 0,
      max: 60,
    },
    halfDayCutoffHours: {
      type: Number,
      default: 4,
      min: 2,
      max: 6,
    },
    weeklyOffDays: {
      type: [String],
      default: ['Sunday'],
    },
    payrollCycle: {
      frequency: { type: String, enum: ['monthly', 'biweekly'], default: 'monthly' },
      payDay: { type: Number, default: 28, min: 1, max: 31 },
      taxDeductionRate: { type: Number, default: 10, min: 0, max: 50 },
    },
    defaultLeaveEntitlements: {
      casualLeave: { type: Number, default: 12 },
      sickLeave: { type: Number, default: 10 },
      annualLeave: { type: Number, default: 15 },
      emergencyLeave: { type: Number, default: 5 },
      maternityLeave: { type: Number, default: 84 },
    },
    alerts: {
      notifyOnLeaveRequest: { type: Boolean, default: true },
      notifyOnLateArrival: { type: Boolean, default: true },
      notifyOnMissedCheckout: { type: Boolean, default: true },
      notifyOnExpiringDocuments: { type: Boolean, default: true },
    },
    lastUpdatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

hrSettingSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('HRSetting', hrSettingSchema);

