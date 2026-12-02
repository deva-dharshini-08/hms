/**
 * Supplier / Vendor Model
 * 
 * Tracks pharmaceutical manufacturers, distributors, contact details,
 * tax registration, credit terms, and status.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const supplierSchema = new mongoose.Schema(
  {
    supplierId: {
      type: String,
      unique: true,
      trim: true,
      index: true,
    },
    companyName: {
      type: String,
      required: [true, 'Company name is required'],
      trim: true,
      index: true,
    },
    contactPerson: {
      type: String,
      trim: true,
      default: '',
    },
    phone: {
      type: String,
      required: [true, 'Phone number is required'],
      trim: true,
    },
    email: {
      type: String,
      required: [true, 'Email address is required'],
      trim: true,
      lowercase: true,
    },
    address: {
      type: String,
      trim: true,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      default: '',
    },
    postalCode: {
      type: String,
      trim: true,
      default: '',
    },
    taxId: {
      type: String,
      trim: true,
      default: '',
    },
    paymentTerms: {
      type: String,
      trim: true,
      default: 'Net 30',
    },
    status: {
      type: String,
      enum: ['Active', 'Inactive'],
      default: 'Active',
      index: true,
    },
    rating: {
      type: Number,
      default: 5.0,
      min: 1.0,
      max: 5.0,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    lastOrderDate: {
      type: String,
      default: null,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
supplierSchema.index({ companyName: 'text', contactPerson: 'text', email: 'text' });

supplierSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Supplier', supplierSchema);

