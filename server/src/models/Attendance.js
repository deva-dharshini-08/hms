/**
 * Attendance Model
 * 
 * Tracks daily staff check-in, check-out, shifts, status, late minutes,
 * working hours, and real-time workforce presence.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const attendanceSchema = new mongoose.Schema(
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
    date: {
      type: Date,
      required: [true, 'Date is required'],
      index: true,
    },
    dateStr: {
      type: String, // 'YYYY-MM-DD'
      required: true,
      index: true,
    },
    shift: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      default: null,
    },
    shiftName: {
      type: String,
      default: 'General Shift',
      trim: true,
    },
    shiftStartTime: {
      type: String,
      default: '09:00 AM',
    },
    shiftEndTime: {
      type: String,
      default: '05:00 PM',
    },
    checkIn: {
      type: Date,
      default: null,
    },
    checkOut: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: [
        'present',
        'absent',
        'on_leave',
        'late',
        'half_day',
        'holiday',
        'weekly_off',
        'not_checked_in',
        'checked_in',
        'missing_checkout',
      ],
      default: 'not_checked_in',
      index: true,
    },
    lateMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    earlyDepartureMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    workingHours: {
      type: Number,
      default: 0,
      min: 0,
    },
    overtimeHours: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalBreakMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    breaks: [
      {
        startTime: { type: Date, default: null },
        endTime: { type: Date, default: null },
        durationMinutes: { type: Number, default: 0 },
        reason: { type: String, default: 'Standard meal/rest break' },
      },
    ],
    isOvernight: {
      type: Boolean,
      default: false,
    },
    shiftEndDateStr: {
      type: String,
      default: '',
    },
    checkInSource: {
      type: String,
      default: 'web_portal',
    },
    checkOutSource: {
      type: String,
      default: 'web_portal',
    },
    checkInIp: {
      type: String,
      default: '',
    },
    checkOutIp: {
      type: String,
      default: '',
    },
    correctionStatus: {
      type: String,
      enum: ['none', 'pending', 'approved', 'rejected'],
      default: 'none',
      index: true,
    },
    correctionRequest: {
      requestedCheckIn: { type: Date, default: null },
      requestedCheckOut: { type: Date, default: null },
      requestedStatus: { type: String, default: '' },
      reason: { type: String, default: '' },
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      requestedAt: { type: Date, default: null },
      reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      reviewedAt: { type: Date, default: null },
      reviewerRemarks: { type: String, default: '' },
    },
    correctionHistory: [
      {
        previousCheckIn: { type: Date, default: null },
        previousCheckOut: { type: Date, default: null },
        previousStatus: { type: String, default: '' },
        previousWorkingHours: { type: Number, default: 0 },
        correctedCheckIn: { type: Date, default: null },
        correctedCheckOut: { type: Date, default: null },
        correctedStatus: { type: String, default: '' },
        correctedWorkingHours: { type: Number, default: 0 },
        reason: { type: String, default: '' },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    isVerified: {
      type: Boolean,
      default: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

attendanceSchema.index({ employee: 1, dateStr: 1, shift: 1 }, { unique: true });
attendanceSchema.index({ hospital: 1, dateStr: 1, status: 1 });
attendanceSchema.index({ hospital: 1, department: 1, dateStr: 1 });

attendanceSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Attendance', attendanceSchema);

