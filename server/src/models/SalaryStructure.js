/**
 * SalaryStructure Model
 * 
 * Manages employee compensation packages, basic salaries, configured allowances,
 * deductions, tax identifiers, and net salary computations.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const salaryStructureSchema = new mongoose.Schema(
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
    },
    department: {
      type: String,
      default: 'General Medicine',
      trim: true,
      index: true,
    },
    designation: {
      type: String,
      default: 'Staff Member',
      trim: true,
    },
    structureName: {
      type: String,
      default: 'Standard Compensation',
      trim: true,
    },
    effectiveFrom: {
      type: Date,
      default: Date.now,
    },
    effectiveTo: {
      type: Date,
      default: null,
    },
    baseSalary: {
      type: Number,
      required: [true, 'Base salary is required'],
      min: [0, 'Base salary cannot be negative'],
    },
    currency: {
      type: String,
      default: 'USD',
      trim: true,
    },
    payFrequency: {
      type: String,
      enum: ['monthly', 'biweekly', 'weekly'],
      default: 'monthly',
    },
    allowances: [
      {
        name: { type: String, required: true, trim: true },
        amount: { type: Number, required: true, min: 0 },
        type: { type: String, default: 'fixed', trim: true },
        category: { type: String, default: 'allowance', trim: true },
      },
    ],
    deductions: [
      {
        name: { type: String, required: true, trim: true },
        amount: { type: Number, required: true, min: 0 },
        type: { type: String, default: 'fixed', trim: true },
        category: { type: String, default: 'statutory', trim: true },
      },
    ],
    employerContributions: [
      {
        name: { type: String, required: true, trim: true },
        amount: { type: Number, required: true, min: 0 },
        type: { type: String, default: 'fixed', trim: true },
        category: { type: String, default: 'benefit', trim: true },
      },
    ],
    grossSalary: {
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
    totalEmployerContributions: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalEmployerCost: {
      type: Number,
      default: 0,
      min: 0,
    },
    netSalary: {
      type: Number,
      default: 0,
      min: 0,
    },
    effectiveDate: {
      type: Date,
      default: Date.now,
    },
    bankAccount: {
      accountHolderName: { type: String, default: '', trim: true },
      bankName: { type: String, default: '', trim: true },
      accountNumber: { type: String, default: '', trim: true },
      ifscCode: { type: String, default: '', trim: true },
      routingNumber: { type: String, default: '', trim: true },
      accountType: { type: String, default: 'Savings', trim: true },
      paymentPreference: {
        type: String,
        enum: ['bank_transfer', 'cheque', 'cash', 'direct_deposit'],
        default: 'bank_transfer',
      },
      isVerified: { type: Boolean, default: false },
    },
    revisions: [
      {
        previousBase: { type: Number, default: 0 },
        newBase: { type: Number, default: 0 },
        previousGross: { type: Number, default: 0 },
        newGross: { type: Number, default: 0 },
        effectiveDate: { type: Date, default: Date.now },
        reason: { type: String, default: '', trim: true },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
      },
    ],
    taxId: {
      type: String,
      default: '',
      trim: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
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

salaryStructureSchema.pre('save', function (next) {
  let allowTotal = 0;
  if (Array.isArray(this.allowances)) {
    for (const a of this.allowances) {
      if (a.type === 'percentage') {
        allowTotal += (this.baseSalary * (a.amount || 0)) / 100;
      } else {
        allowTotal += a.amount || 0;
      }
    }
  }
  this.totalAllowances = allowTotal;
  this.grossSalary = this.baseSalary + allowTotal;

  let deductTotal = 0;
  if (Array.isArray(this.deductions)) {
    for (const d of this.deductions) {
      if (d.type === 'percentage') {
        deductTotal += (this.grossSalary * (d.amount || 0)) / 100;
      } else {
        deductTotal += d.amount || 0;
      }
    }
  }
  this.totalDeductions = deductTotal;
  this.netSalary = Math.max(0, this.grossSalary - deductTotal);

  let employerContribTotal = 0;
  if (Array.isArray(this.employerContributions)) {
    for (const ec of this.employerContributions) {
      if (ec.type === 'percentage') {
        employerContribTotal += (this.baseSalary * (ec.amount || 0)) / 100;
      } else {
        employerContribTotal += ec.amount || 0;
      }
    }
  }
  this.totalEmployerContributions = employerContribTotal;
  this.totalEmployerCost = this.grossSalary + employerContribTotal;

  if (typeof next === 'function') next();
});

salaryStructureSchema.index({ hospital: 1, employee: 1 }, { unique: true });

salaryStructureSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('SalaryStructure', salaryStructureSchema);

