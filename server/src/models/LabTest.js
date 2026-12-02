/**
 * Laboratory Test Catalog Model
 * 
 * Standardized diagnostic test definitions, normal reference ranges,
 * clinical parameters, critical panic thresholds, specimen logistics,
 * test panels / profiles, and audit-tracked price histories.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const testParameterSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    unit: {
      type: String,
      default: '',
      trim: true,
    },
    dataType: {
      type: String,
      enum: ['Numeric', 'Text', 'Select', 'Calculated'],
      default: 'Numeric',
    },
    referenceRange: {
      type: String,
      default: '',
      trim: true,
    },
    minValue: {
      type: Number,
      default: null,
    },
    maxValue: {
      type: Number,
      default: null,
    },
    criticalLow: {
      type: Number,
      default: null,
    },
    criticalHigh: {
      type: Number,
      default: null,
    },
    options: {
      type: [String],
      default: [],
    },
    gender: {
      type: String,
      enum: ['Both', 'Male', 'Female'],
      default: 'Both',
    },
    ageGroup: {
      type: String,
      default: 'All Ages',
      trim: true,
    },
  },
  { _id: true }
);

const priceHistorySchema = new mongoose.Schema(
  {
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    effectiveDate: {
      type: Date,
      default: Date.now,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changedByName: {
      type: String,
      default: '',
      trim: true,
    },
    reason: {
      type: String,
      default: 'Initial catalog pricing',
      trim: true,
    },
  },
  { _id: true }
);

const labTestSchema = new mongoose.Schema(
  {
    testCode: {
      type: String,
      required: [true, 'Test code is required'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    testName: {
      type: String,
      required: [true, 'Test name is required'],
      trim: true,
    },
    displayName: {
      type: String,
      default: '',
      trim: true,
    },
    category: {
      type: String,
      default: 'General',
      index: true,
      trim: true,
    },
    testType: {
      type: String,
      enum: ['Individual', 'Panel'],
      default: 'Individual',
      index: true,
    },
    // Array of component tests if this is a bundled diagnostic panel
    panelTests: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'LabTest',
      },
    ],
    department: {
      type: String,
      default: 'Central Diagnostic Laboratory',
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
    },
    // Specimen Configuration
    sampleType: {
      type: String,
      required: [true, 'Sample type is required'],
      trim: true,
    },
    sampleContainer: {
      type: String,
      default: 'Standard Container',
      trim: true,
    },
    requiredQuantity: {
      type: String,
      default: '2 mL',
      trim: true,
    },
    fastingRequired: {
      type: Boolean,
      default: false,
    },
    collectionRequirements: {
      type: String,
      default: '',
      trim: true,
    },
    specialHandling: {
      type: String,
      default: 'None',
      trim: true,
    },
    storageRequirements: {
      type: String,
      default: 'Refrigerate (2-8°C)',
      trim: true,
    },
    processingDepartment: {
      type: String,
      default: 'Central Diagnostic Laboratory',
      trim: true,
    },
    turnaroundTimeHours: {
      type: Number,
      default: 4,
      min: 1,
    },
    verificationRequired: {
      type: Boolean,
      default: true,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    // Pricing Configuration
    price: {
      type: Number,
      default: 0,
      min: 0,
    },
    currency: {
      type: String,
      default: 'USD',
      trim: true,
    },
    priceHistory: [priceHistorySchema],
    parameters: [testParameterSchema],
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    hospitalId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
    },
    branchCode: {
      type: String,
      default: 'MAIN-01',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

labTestSchema.index({ patient: 1, status: 1, createdAt: -1 });
labTestSchema.index({ status: 1, createdAt: -1 });

labTestSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('LabTest', labTestSchema);
