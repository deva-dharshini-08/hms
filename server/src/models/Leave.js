/**
 * Leave Model
 * 
 * Manages clinical doctor and medical staff leave requests, approvals,
 * leave balances, and integration with scheduling availability and appointment booking.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const leaveSchema = new mongoose.Schema(
  {
    leaveId: {
      type: String,
      unique: true,
      required: true,
      index: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Staff reference is required'],
      index: true,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      index: true,
      default: null,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
    },
    department: {
      type: String,
      default: 'General Medicine',
      trim: true,
    },
    leaveType: {
      type: String,
      enum: [
        'Casual Leave',
        'Sick Leave',
        'Earned Leave',
        'Annual Leave',
        'Emergency Leave',
        'Unpaid Leave',
        'Maternity/Paternity Leave',
        'Maternity Leave',
        'Paternity Leave',
        'Privilege Leave',
        'Study/Conference Leave',
        'Compensatory Off',
        'Bereavement Leave',
        'Other',
      ],
      default: 'Casual Leave',
      required: [true, 'Leave type is required'],
      index: true,
    },
    startDate: {
      type: Date,
      required: [true, 'Leave start date is required'],
      index: true,
    },
    endDate: {
      type: Date,
      required: [true, 'Leave end date is required'],
      index: true,
    },
    startDateStr: {
      type: String,
      index: true,
      default: '',
    },
    endDateStr: {
      type: String,
      index: true,
      default: '',
    },
    isPaid: {
      type: Boolean,
      default: true,
    },
    isHalfDay: {
      type: Boolean,
      default: false,
    },
    halfDayType: {
      type: String,
      enum: ['First Half', 'Second Half', 'None'],
      default: 'None',
    },
    startTime: {
      type: String,
      default: null,
    },
    endTime: {
      type: String,
      default: null,
    },
    daysCount: {
      type: Number,
      required: true,
      min: 0.5,
      default: 1,
    },
    reason: {
      type: String,
      required: [true, 'Reason for leave is required'],
      trim: true,
      maxlength: [1000, 'Reason cannot exceed 1000 characters'],
    },
    contactDuringLeave: {
      phone: { type: String, default: '' },
      emergencyContactName: { type: String, default: '' },
    },
    attachmentUrl: {
      type: String,
      default: '',
    },
    documentName: {
      type: String,
      default: '',
    },
    documentSize: {
      type: Number,
      default: 0,
    },
    documentMime: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: [
        'Pending',
        'Approved',
        'Rejected',
        'Cancelled',
        'Under Review',
        'Information Requested',
        'Draft',
        'Withdrawn',
      ],
      default: 'Pending',
      index: true,
    },
    additionalInfo: {
      requestPrompt: { type: String, default: '' },
      requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      requestedAt: { type: Date, default: null },
      response: { type: String, default: '' },
      respondedAt: { type: Date, default: null },
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        actionBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actionAt: { type: Date, default: Date.now },
        remarks: { type: String, default: '' },
      },
    ],
    balanceSnapshot: {
      opening: { type: Number, default: 0 },
      used: { type: Number, default: 0 },
      pending: { type: Number, default: 0 },
      available: { type: Number, default: 0 },
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reviewedAt: {
      type: Date,
      default: null,
    },
    reviewerRemarks: {
      type: String,
      default: '',
      trim: true,
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    conflictingAppointmentsCount: {
      type: Number,
      default: 0,
    },
    conflictDetails: [
      {
        appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
        patientName: { type: String, default: '' },
        patientId: { type: String, default: '' },
        appointmentDate: { type: Date, default: null },
        appointmentTime: { type: String, default: '' },
        status: { type: String, default: '' },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

leaveSchema.pre('validate', function () {
  if (this.employee && !this.doctor) {
    this.doctor = this.employee;
  }
  if (this.doctor && !this.employee) {
    this.employee = this.doctor;
  }
  if (this.startDate && !this.startDateStr) {
    this.startDateStr = new Date(this.startDate).toISOString().split('T')[0];
  }
  if (this.endDate && !this.endDateStr) {
    this.endDateStr = new Date(this.endDate).toISOString().split('T')[0];
  }
  if (this.leaveType === 'Unpaid Leave') {
    this.isPaid = false;
  }
});

leaveSchema.index({ doctor: 1, startDate: 1, endDate: 1, status: 1 });
leaveSchema.index({ employee: 1, startDate: 1, endDate: 1, status: 1 });
leaveSchema.index({ hospital: 1, status: 1, startDate: 1 });

leaveSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Leave', leaveSchema);
