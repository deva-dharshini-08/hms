/**
 * Purchase Order Model
 * 
 * Tracks procurement requisitions, ordered line items, fulfillment progress,
 * goods receiving history, and supplier references.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const poItemSchema = new mongoose.Schema(
  {
    medicineId: {
      type: String,
      required: true,
      trim: true,
    },
    medicineName: {
      type: String,
      required: true,
      trim: true,
    },
    quantity: {
      type: Number,
      required: true,
      min: [1, 'Quantity must be at least 1'],
    },
    receivedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    pendingQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: [0, 'Unit price cannot be negative'],
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const goodsReceiptRecordSchema = new mongoose.Schema(
  {
    grnNumber: {
      type: String,
      required: true,
    },
    receivedDate: {
      type: String,
      required: true,
    },
    receivedBy: {
      type: String,
      required: true,
    },
    invoiceNumber: {
      type: String,
      default: '',
    },
    items: [
      {
        medicineId: String,
        medicineName: String,
        batchNumber: String,
        mfgDate: String,
        expiryDate: String,
        acceptedQuantity: Number,
        damagedQuantity: Number,
        damageReason: String,
      },
    ],
    notes: String,
  },
  { timestamps: true }
);

const purchaseOrderSchema = new mongoose.Schema(
  {
    poNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    supplierId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    supplierName: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    orderDate: {
      type: String,
      required: true,
    },
    expectedDate: {
      type: String,
      default: null,
    },
    receivedDate: {
      type: String,
      default: null,
    },
    items: [poItemSchema],
    subtotal: {
      type: Number,
      required: true,
      default: 0,
    },
    tax: {
      type: Number,
      default: 0,
    },
    discount: {
      type: Number,
      default: 0,
    },
    grandTotal: {
      type: Number,
      required: true,
      default: 0,
    },
    status: {
      type: String,
      enum: ['Draft', 'Ordered', 'Partially Received', 'Received', 'Cancelled'],
      default: 'Ordered',
      index: true,
    },
    notes: {
      type: String,
      trim: true,
      default: '',
    },
    receivedHistory: [goodsReceiptRecordSchema],
    createdBy: {
      type: String,
      default: 'Pharmacist',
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
purchaseOrderSchema.index({ poNumber: 1, supplierName: 1, status: 1 });

purchaseOrderSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('PurchaseOrder', purchaseOrderSchema);

