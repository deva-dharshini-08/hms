/**
 * Nurse Medication Model (eMAR)
 * 
 * Tracks inpatient scheduled medication doses, administration states (Due, Given, Held),
 * nurse attribution, timestamps, and hold rationales.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const nurseMedicationSchema = new mongoose.Schema(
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
    ward: {
      type: String,
      default: 'Ward 3A - Medical',
    },
    drugName: {
      type: String,
      required: true,
      trim: true,
    },
    dosage: {
      type: String,
      required: true,
      trim: true,
    },
    route: {
      type: String,
      required: true,
      default: 'Oral (PO)',
    },
    frequency: {
      type: String,
      required: true,
      default: 'Once Daily',
    },
    dueTime: {
      type: String,
      required: true,
      default: '09:00 AM',
    },
    scheduledDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    status: {
      type: String,
      enum: ['Due', 'Given', 'Held', 'Omitted', 'Delayed', 'Cancelled'],
      default: 'Due',
      index: true,
    },
    orderedBy: {
      type: String,
      default: 'Attending Physician',
    },
    indication: {
      type: String,
      default: '',
    },
    instructions: {
      type: String,
      default: '',
    },
    pharmacyStatus: {
      type: String,
      enum: ['Dispensed', 'Ward Stock', 'Verified', 'Pending Dispense'],
      default: 'Dispensed',
    },
    allergies: {
      type: String,
      default: 'NKDA',
    },
    administeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    administeredByName: {
      type: String,
      default: '',
    },
    administeredAt: {
      type: Date,
      default: null,
    },
    adminNotes: {
      type: String,
      default: '',
    },
    heldBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    heldByName: {
      type: String,
      default: '',
    },
    heldAt: {
      type: Date,
      default: null,
    },
    holdReason: {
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

nurseMedicationSchema.index({ patientId: 1, status: 1, dueTime: 1 });
nurseMedicationSchema.index({ status: 1, dueTime: 1 });

nurseMedicationSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('NurseMedication', nurseMedicationSchema);
