/**
 * Doctor Instruction Model
 * 
 * Clinical orders and instructions issued by attending physicians to nursing staff.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const doctorInstructionSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
    },
    patientId: {
      type: String,
      default: '',
    },
    patientName: {
      type: String,
      required: true,
      trim: true,
    },
    roomBed: {
      type: String,
      default: '',
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    doctorName: {
      type: String,
      required: true,
      default: 'Attending Physician',
    },
    department: {
      type: String,
      default: 'General Medicine',
    },
    instruction: {
      type: String,
      required: true,
      trim: true,
    },
    priority: {
      type: String,
      enum: ['Routine', 'Urgent', 'STAT'],
      default: 'Routine',
    },
    type: {
      type: String,
      default: 'Diagnostic / Neuro',
    },
    timeOrdered: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['Active', 'Pending Acknowledgement', 'Acknowledged', 'In Progress', 'Completed', 'Cancelled'],
      default: 'Active',
      index: true,
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedByName: {
      type: String,
      default: '',
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    inProgressBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    inProgressByName: {
      type: String,
      default: '',
    },
    inProgressAt: {
      type: Date,
      default: null,
    },
    completedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    completedByName: {
      type: String,
      default: '',
    },
    completedAt: {
      type: Date,
      default: null,
    },
    executionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    cancelledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    cancelledByName: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    linkedCareTask: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'NurseCareTask',
      default: null,
    },
    effectiveTime: {
      type: String,
      default: '',
    },
    ward: {
      type: String,
      default: 'Ward 3A - Medical',
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

doctorInstructionSchema.index({ patientId: 1, status: 1, createdAt: -1 });

doctorInstructionSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('DoctorInstruction', doctorInstructionSchema);
