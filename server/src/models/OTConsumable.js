/**
 * OT Consumable Model
 * 
 * Manages operation theatre sterile consumables, sutures, drapes, trocars,
 * anesthesia disposables, stock balances, low-stock thresholds, and expiry tracking.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const otConsumableSchema = new mongoose.Schema(
  {
    itemCode: {
      type: String,
      required: [true, 'Item code is required'],
      trim: true,
      uppercase: true, // e.g. "CON-SUT-01"
    },
    itemName: {
      type: String,
      required: [true, 'Consumable item name is required'],
      trim: true,
    },
    category: {
      type: String,
      enum: ['Sutures', 'Gloves', 'Disposables', 'Anesthesia', 'Drapes & Packs', 'Implants', 'Dressings', 'Surgical Blades', 'Other'],
      default: 'Disposables',
    },
    operationTheatre: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'OperationTheatre',
      default: null,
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
    availableQuantity: {
      type: Number,
      default: 50,
      min: 0,
    },
    reservedQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    minimumThreshold: {
      type: Number,
      default: 15,
      min: 0,
    },
    unit: {
      type: String,
      default: 'pack',
      trim: true,
    },
    batchNumber: {
      type: String,
      default: 'BATCH-2026-A',
      trim: true,
    },
    expiryDate: {
      type: Date,
      required: true,
    },
    isLowStock: {
      type: Boolean,
      default: false,
    },
    isExpired: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

otConsumableSchema.index({ hospital: 1, hospitalBranch: 1, isLowStock: 1 });
otConsumableSchema.index({ hospital: 1, itemCode: 1 }, { unique: true });

otConsumableSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('OTConsumable', otConsumableSchema);

