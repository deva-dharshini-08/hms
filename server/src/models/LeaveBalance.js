/**
 * LeaveBalance Model
 * 
 * Manages institutional employee leave balances, entitlements, accrued days,
 * approved used days, pending reservations, and manual adjustments per calendar year.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const leaveCategorySchema = new mongoose.Schema(
  {
    entitled: { type: Number, default: 0, min: 0 },
    used: { type: Number, default: 0, min: 0 },
    pending: { type: Number, default: 0, min: 0 },
    adjusted: { type: Number, default: 0 },
  },
  { _id: false }
);

const leaveBalanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Employee reference is required'],
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: true,
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
    },
    year: {
      type: Number,
      default: () => new Date().getFullYear(),
      required: true,
      index: true,
    },
    balances: {
      casualLeave: { type: leaveCategorySchema, default: () => ({ entitled: 12, used: 0, pending: 0, adjusted: 0 }) },
      sickLeave: { type: leaveCategorySchema, default: () => ({ entitled: 10, used: 0, pending: 0, adjusted: 0 }) },
      annualLeave: { type: leaveCategorySchema, default: () => ({ entitled: 15, used: 0, pending: 0, adjusted: 0 }) },
      emergencyLeave: { type: leaveCategorySchema, default: () => ({ entitled: 5, used: 0, pending: 0, adjusted: 0 }) },
      maternityLeave: { type: leaveCategorySchema, default: () => ({ entitled: 84, used: 0, pending: 0, adjusted: 0 }) },
      paternityLeave: { type: leaveCategorySchema, default: () => ({ entitled: 14, used: 0, pending: 0, adjusted: 0 }) },
      studyLeave: { type: leaveCategorySchema, default: () => ({ entitled: 7, used: 0, pending: 0, adjusted: 0 }) },
      unpaidLeave: { type: leaveCategorySchema, default: () => ({ entitled: 999, used: 0, pending: 0, adjusted: 0 }) },
      compensatoryOff: { type: leaveCategorySchema, default: () => ({ entitled: 0, used: 0, pending: 0, adjusted: 0 }) },
      other: { type: leaveCategorySchema, default: () => ({ entitled: 5, used: 0, pending: 0, adjusted: 0 }) },
    },
    adjustments: [
      {
        leaveType: { type: String, required: true },
        amount: { type: Number, required: true },
        reason: { type: String, required: true },
        adjustedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        adjustedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

leaveBalanceSchema.index({ employee: 1, year: 1 }, { unique: true });
leaveBalanceSchema.index({ hospital: 1, year: 1 });

leaveBalanceSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('LeaveBalance', leaveBalanceSchema);
