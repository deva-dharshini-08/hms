/**
 * Payslip Model
 * 
 * Individual employee itemized compensation vouchers, itemized allowances/deductions,
 * net disbursement, and payment status tracking.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const payslipSchema = new mongoose.Schema(
  {
    payslipId: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      index: true,
    },
    payroll: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payroll',
      required: [true, 'Payroll run reference is required'],
      index: true,
    },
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
    },
    department: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    designation: {
      type: String,
      default: 'Staff Member',
      trim: true,
    },
    period: {
      type: String, // 'YYYY-MM'
      required: true,
      index: true,
    },
    periodName: {
      type: String, // 'November 2026'
      required: true,
      trim: true,
    },
    baseSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      default: 'USD',
    },
    allowances: [
      {
        name: { type: String, required: true },
        amount: { type: Number, required: true, min: 0 },
      },
    ],
    deductions: [
      {
        name: { type: String, required: true },
        amount: { type: Number, required: true, min: 0 },
      },
    ],
    grossSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    netSalary: {
      type: Number,
      required: true,
      min: 0,
    },
    amountPaid: {
      type: Number,
      default: 0,
      min: 0,
    },
    remainingAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentMethod: {
      type: String,
      enum: ['bank_transfer', 'cheque', 'cash', 'direct_deposit'],
      default: 'bank_transfer',
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'processed', 'partially_paid', 'paid', 'failed', 'cancelled'],
      default: 'pending',
      index: true,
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
    paymentHistory: [
      {
        amount: { type: Number, required: true },
        paymentMethod: { type: String, default: 'bank_transfer' },
        paymentReference: { type: String, default: '' },
        paymentDate: { type: Date, default: Date.now },
        paidBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        notes: { type: String, default: '' },
      },
    ],
    employerContributions: [
      {
        name: { type: String, required: true },
        amount: { type: Number, required: true, min: 0 },
      },
    ],
    totalEmployerContributions: {
      type: Number,
      default: 0,
      min: 0,
    },
    isFinalized: {
      type: Boolean,
      default: false,
      index: true,
    },
    generatedAt: {
      type: Date,
      default: Date.now,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    bankDetails: {
      accountHolderName: { type: String, default: '' },
      bankName: { type: String, default: '' },
      accountNumber: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      routingNumber: { type: String, default: '' },
    },
    taxId: {
      type: String,
      default: '',
    },
    attendanceSummary: {
      workingDays: { type: Number, default: 0 },
      presentDays: { type: Number, default: 0 },
      paidLeaveDays: { type: Number, default: 0 },
      unpaidLeaveDays: { type: Number, default: 0 },
      weeklyOffDays: { type: Number, default: 0 },
      payableDays: { type: Number, default: 0 },
      totalHours: { type: Number, default: 0 },
      overtimeHours: { type: Number, default: 0 },
      unpaidLeaveDeduction: { type: Number, default: 0 },
    },
    notes: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

payslipSchema.pre('save', function (next) {
  if (this.amountPaid === undefined || this.amountPaid === null) {
    this.amountPaid = 0;
  }
  this.remainingAmount = Math.max(0, (this.netSalary || 0) - (this.amountPaid || 0));
  if (this.amountPaid >= this.netSalary && this.netSalary > 0) {
    this.paymentStatus = 'paid';
    if (!this.paidAt) this.paidAt = new Date();
  } else if (this.amountPaid > 0) {
    this.paymentStatus = 'partially_paid';
  }
  if (typeof next === 'function') next();
});

payslipSchema.index({ hospital: 1, employee: 1, period: 1 }, { unique: true });
payslipSchema.index({ hospital: 1, period: 1 });

payslipSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Payslip', payslipSchema);

