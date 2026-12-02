/**
 * Nurse Note Model (SOAP)
 * 
 * Clinical nursing progress notes: Subjective, Objective, Assessment, Plan.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const nurseNoteSchema = new mongoose.Schema(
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
      required: true,
      trim: true,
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
    author: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorName: {
      type: String,
      default: 'Staff Nurse, RN',
    },
    shift: {
      type: String,
      enum: ['Morning Shift', 'Evening Shift', 'Night Shift'],
      default: 'Morning Shift',
    },
    category: {
      type: String,
      enum: ['Routine Care', 'Physician Notification', 'Post-Op Assessment', 'Admission Assessment', 'Wound Care', 'General'],
      default: 'Routine Care',
    },
    soap: {
      s: { type: String, default: '', trim: true },
      o: { type: String, default: '', trim: true },
      a: { type: String, default: '', trim: true },
      p: { type: String, default: '', trim: true },
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

nurseNoteSchema.index({ patientId: 1, createdAt: -1 });

nurseNoteSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('NurseNote', nurseNoteSchema);
