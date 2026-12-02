/**
 * Shift Assignment Model
 * 
 * Individual date-specific employee shift assignments, department coverage,
 * conflict tracking, and integration with daily workforce attendance rosters.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const shiftAssignmentSchema = new mongoose.Schema(
  {
    assignmentId: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      index: true,
    },
    roster: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Roster',
      default: null,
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
      index: true,
    },
    department: {
      type: String,
      required: [true, 'Department is required'],
      trim: true,
      index: true,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Employee reference is required'],
      index: true,
    },
    shift: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      required: [true, 'Shift reference is required'],
      index: true,
    },
    shiftName: {
      type: String,
      required: true,
      trim: true,
    },
    shiftCode: {
      type: String,
      default: 'GEN',
      trim: true,
    },
    shiftCategory: {
      type: String,
      enum: ['morning', 'afternoon', 'evening', 'night', 'general', 'rotational'],
      default: 'general',
      index: true,
    },
    shiftStartTime: {
      type: String,
      required: true,
      trim: true,
    },
    shiftEndTime: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: Date,
      required: true,
      index: true,
    },
    dateStr: {
      type: String, // 'YYYY-MM-DD'
      required: true,
      index: true,
    },
    isOvernight: {
      type: Boolean,
      default: false,
    },
    shiftEndDateStr: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['scheduled', 'confirmed', 'swapped', 'cancelled', 'completed'],
      default: 'scheduled',
      index: true,
    },
    conflictWarning: {
      type: String,
      default: '',
      trim: true,
    },
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    remarks: {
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

shiftAssignmentSchema.index({ employee: 1, dateStr: 1, shift: 1 }, { unique: true });
shiftAssignmentSchema.index({ hospital: 1, department: 1, dateStr: 1 });
shiftAssignmentSchema.index({ hospital: 1, dateStr: 1, shiftCategory: 1 });

shiftAssignmentSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('ShiftAssignment', shiftAssignmentSchema);

