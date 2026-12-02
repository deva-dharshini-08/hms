/**
 * Shift Handover Model (SBAR Clinical Tool)
 * 
 * Formal nursing shift handover documentation:
 * Situation, Background, Assessment, Recommendation.
 * Tracks shift transition, patient-level clinical snapshot,
 * pending orders, vitals, care tasks, eMAR items, emergency alerts,
 * and post-handover auditable amendments.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const patientHandoverSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      default: null,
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
      default: 'Inpatient',
    },
    age: {
      type: Number,
      default: 0,
    },
    gender: {
      type: String,
      default: '',
    },
    bloodGroup: {
      type: String,
      default: '',
    },
    room: {
      type: String,
      default: '',
    },
    bed: {
      type: String,
      default: '',
    },
    ward: {
      type: String,
      default: '',
    },
    diagnosis: {
      type: String,
      default: 'Clinical Evaluation',
    },
    acuity: {
      type: String,
      enum: ['Stable', 'Monitoring', 'Critical', 'Post-Op'],
      default: 'Stable',
    },
    codeStatus: {
      type: String,
      default: 'Full Code',
    },
    allergies: {
      type: String,
      default: 'NKDA',
    },
    diet: {
      type: String,
      default: 'Regular Hospital Diet',
    },
    ivAccess: {
      type: String,
      default: 'Saline Lock',
    },
    oxygen: {
      type: String,
      default: 'Room Air',
    },
    foley: {
      type: String,
      default: 'None',
    },
    attendingDoctor: {
      type: String,
      default: 'Attending Physician',
    },
    admissionDate: {
      type: Date,
      default: null,
    },
    latestVitals: {
      bp: { type: String, default: '—' },
      hr: { type: Number, default: null },
      spo2: { type: Number, default: null },
      temp: { type: String, default: '—' },
      rr: { type: Number, default: null },
      glucose: { type: Number, default: null },
      painScore: { type: String, default: '0/10' },
      status: { type: String, default: 'normal' },
      time: { type: String, default: '' },
      recordedAt: { type: Date, default: null },
    },
    pendingMeds: [
      {
        drugName: String,
        dosage: String,
        route: String,
        dueTime: String,
        status: String,
        indication: String,
      },
    ],
    pendingTasks: [
      {
        task: String,
        category: String,
        priority: String,
        dueTime: String,
      },
    ],
    activeInstructions: [
      new mongoose.Schema(
        {
          instruction: { type: String, default: '' },
          priority: { type: String, default: 'Routine' },
          doctorName: { type: String, default: '' },
          type: { type: String, default: '' },
          timeOrdered: { type: String, default: '' },
        },
        { _id: false }
      ),
    ],
    activeAlerts: [
      new mongoose.Schema(
        {
          room: { type: String, default: '' },
          bed: { type: String, default: '' },
          type: { type: String, default: '' },
          urgency: { type: String, default: 'Normal' },
          details: { type: String, default: '' },
        },
        { _id: false }
      ),
    ],
    recentNotes: [
      {
        category: String,
        timestamp: String,
        author: String,
        summary: String,
      },
    ],
    sbar: {
      situation: { type: String, default: '' },
      background: { type: String, default: '' },
      assessment: { type: String, default: '' },
      recommendation: { type: String, default: '' },
    },
    shiftEvents: {
      type: String,
      default: '',
    },
    specialPrecautions: {
      type: String,
      default: '',
    },
  },
  { _id: true }
);

const shiftHandoverSchema = new mongoose.Schema(
  {
    handoverCode: {
      type: String,
      unique: true,
      sparse: true,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hospital',
      default: null,
      index: true,
    },
    nurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    nurseName: {
      type: String,
      required: true,
      default: 'Charge Nurse, RN',
    },
    incomingNurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    incomingNurseName: {
      type: String,
      default: 'Incoming Staff Nurse, RN',
    },
    shift: {
      type: String,
      enum: ['Morning Shift', 'Evening Shift', 'Night Shift'],
      default: 'Morning Shift',
      index: true,
    },
    shiftTimeRange: {
      type: String,
      default: '07:00 AM - 03:00 PM',
    },
    ward: {
      type: String,
      default: 'Ward 3A - Medical',
      index: true,
    },
    date: {
      type: String,
      default: () => new Date().toISOString().split('T')[0],
      index: true,
    },
    status: {
      type: String,
      enum: ['Draft', 'Submitted', 'Acknowledged', 'Cancelled'],
      default: 'Submitted',
      index: true,
    },
    submittedAt: {
      type: Date,
      default: null,
    },
    acknowledgedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    acknowledgedByName: {
      type: String,
      default: null,
    },
    acknowledgedAt: {
      type: Date,
      default: null,
    },
    acknowledgementNotes: {
      type: String,
      default: '',
    },
    patientsCount: {
      type: Number,
      default: 0,
    },
    criticalCount: {
      type: Number,
      default: 0,
    },
    pendingTasksCount: {
      type: Number,
      default: 0,
    },
    pendingMedsCount: {
      type: Number,
      default: 0,
    },
    unacknowledgedInstructionsCount: {
      type: Number,
      default: 0,
    },
    activeAlertsCount: {
      type: Number,
      default: 0,
    },
    summary: {
      type: String,
      default: 'Shift handover report completed without acute incidents.',
    },
    sbar: {
      situation: { type: String, default: 'All inpatients stable in Ward 3A.' },
      background: { type: String, default: 'Morning medications administered. Vitals logged.' },
      assessment: { type: String, default: 'One patient on tele monitoring with transient elevated BP.' },
      recommendation: { type: String, default: 'Repeat Q2H neuro checks and monitor Troponin lab result at 11:00 AM.' },
    },
    patients: [patientHandoverSchema],
    amendments: [
      {
        author: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        authorName: {
          type: String,
          required: true,
        },
        note: {
          type: String,
          required: true,
        },
        createdAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Auto-generate human-readable handoverCode pre-save
shiftHandoverSchema.pre('save', function () {
  if (!this.handoverCode) {
    const dStr = (this.date || new Date().toISOString().split('T')[0]).replace(/-/g, '');
    const rand = Math.floor(1000 + Math.random() * 9000);
    this.handoverCode = `HO-${dStr}-${rand}`;
  }
});

shiftHandoverSchema.index({ nurse: 1, createdAt: -1 });
shiftHandoverSchema.index({ status: 1, createdAt: -1 });

shiftHandoverSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('ShiftHandover', shiftHandoverSchema);
