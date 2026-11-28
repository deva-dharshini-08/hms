/**
 * Shift Swap Request Model
 * 
 * Manages peer-to-peer employee shift swaps, individual shift change requests,
 * supervisor approvals, and audit trail.
 */

const mongoose = require('mongoose');

const shiftSwapRequestSchema = new mongoose.Schema(
  {
    swapId: {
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
    requestType: {
      type: String,
      enum: ['swap', 'change', 'cancellation'],
      default: 'swap',
    },
    requestingEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Requesting employee reference is required'],
      index: true,
    },
    targetEmployee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    sourceAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShiftAssignment',
      required: [true, 'Source shift assignment reference is required'],
    },
    targetAssignment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ShiftAssignment',
      default: null,
    },
    requestedShift: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Shift',
      default: null,
    },
    requestedDateStr: {
      type: String,
      default: '',
    },
    reason: {
      type: String,
      required: [true, 'Reason for shift swap/change is required'],
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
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
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

shiftSwapRequestSchema.index({ hospital: 1, status: 1 });
shiftSwapRequestSchema.index({ requestingEmployee: 1, status: 1 });
shiftSwapRequestSchema.index({ targetEmployee: 1, status: 1 });

module.exports = mongoose.model('ShiftSwapRequest', shiftSwapRequestSchema);

