/**
 * Shift Model
 * 
 * Manages hospital work shifts, rosters, timings, department coverage,
 * and staff assignments.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const shiftSchema = new mongoose.Schema(
  {
    shiftId: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Shift name is required'],
      trim: true,
    },
    code: {
      type: String,
      required: [true, 'Shift code is required'],
      uppercase: true,
      trim: true,
      index: true,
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
    },
    department: {
      type: String,
      default: 'All Departments',
      trim: true,
      index: true,
    },
    startTime: {
      type: String,
      required: [true, 'Start time is required'],
      trim: true,
    },
    endTime: {
      type: String,
      required: [true, 'End time is required'],
      trim: true,
    },
    assignedEmployees: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    requiredStaffCount: {
      type: Number,
      default: 5,
      min: 1,
    },
    daysOfWeek: {
      type: [String],
      default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    },
    category: {
      type: String,
      enum: ['morning', 'afternoon', 'evening', 'night', 'general', 'rotational'],
      default: 'general',
      index: true,
    },
    gracePeriodMinutes: {
      type: Number,
      default: 15,
      min: 0,
    },
    breakDurationMinutes: {
      type: Number,
      default: 30,
      min: 0,
    },
    expectedHours: {
      type: Number,
      default: 8,
      min: 1,
    },
    isOvernight: {
      type: Boolean,
      default: false,
    },
    applicableBranches: {
      type: [String],
      default: ['MAIN-01'],
    },
    effectiveStartDate: {
      type: Date,
      default: Date.now,
    },
    effectiveEndDate: {
      type: Date,
      default: null,
    },
    color: {
      type: String,
      default: '#0891b2',
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    description: {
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

shiftSchema.index({ hospital: 1, code: 1 }, { unique: true });
shiftSchema.index({ hospital: 1, isActive: 1 });

shiftSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Shift', shiftSchema);

