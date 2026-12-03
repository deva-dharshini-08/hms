/**
 * Payroll Model
 * 
 * Manages institutional payroll runs, periods, aggregates, status lifecycles,
 * and approval gates.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const payrollSchema = new mongoose.Schema(
  {
    payrollId: {
      type: String,
      unique: true,
      required: true,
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
      index: true,
    },
    department: {
      type: String,
      default: 'All Departments',
      trim: true,
    },
    period: {
      type: String, // 'YYYY-MM'
      required: [true, 'Payroll period is required'],
      index: true,
    },
    periodName: {
      type: String, // 'November 2026'
      required: true,
      trim: true,
    },
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'processing', 'pending_approval', 'approved', 'finalized', 'processed', 'partially_paid', 'paid', 'rejected', 'cancelled'],
      default: 'draft',
      index: true,
    },
    totalEmployees: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalGross: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAllowances: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalDeductions: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalNet: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalRemaining: {
      type: Number,
      default: 0,
      min: 0,
    },
    payslipsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    processedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    processedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    finalizedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    finalizedAt: {
      type: Date,
      default: null,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    paymentReference: {
      type: String,
      default: '',
      trim: true,
    },
    paymentDate: {
      type: Date,
      default: null,
    },
    rejectionRemarks: {
      type: String,
      default: '',
      trim: true,
    },
    statusHistory: [
      {
        status: { type: String, required: true },
        actionBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        actionAt: { type: Date, default: Date.now },
        remarks: { type: String, default: '' },
      },
    ],
    correctionHistory: [
      {
        reason: { type: String, required: true },
        adjustmentAmount: { type: Number, default: 0 },
        previousTotalNet: { type: Number, default: 0 },
        newTotalNet: { type: Number, default: 0 },
        correctedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        correctedAt: { type: Date, default: Date.now },
      },
    ],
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

payrollSchema.index({ hospital: 1, period: 1 });
payrollSchema.index({ hospital: 1, status: 1 });

payrollSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Payroll', payrollSchema);

