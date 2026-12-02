/**
 * Nurse Care Task Model
 * 
 * Shift care tasks checklist, wound care, mobility, and clinical duties.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const nurseCareTaskSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
    },
    patientName: {
      type: String,
      default: '',
    },
    roomBed: {
      type: String,
      default: '',
    },
    task: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Assessment', 'Medication', 'Mobility', 'I/O Fluid', 'IV Therapy', 'Safety', 'General'],
      default: 'General',
    },
    priority: {
      type: String,
      enum: ['Low', 'Medium', 'High', 'Critical'],
      default: 'Medium',
    },
    dueTime: {
      type: String,
      default: '09:00 AM',
    },
    completed: {
      type: Boolean,
      default: false,
      index: true,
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
    assignedNurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

nurseCareTaskSchema.index({ patientId: 1, completed: 1, dueTime: 1 });

nurseCareTaskSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('NurseCareTask', nurseCareTaskSchema);
