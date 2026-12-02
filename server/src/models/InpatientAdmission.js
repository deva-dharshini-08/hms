/**
 * Inpatient Admission Model
 * 
 * Manages admitted inpatients, bed assignments, clinical acuity,
 * attending physicians, assigned primary nursing staff, discharge planning,
 * financial coordination, and bed transfer audit trail.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const inpatientAdmissionSchema = new mongoose.Schema(
  {
    admissionId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      index: true,
    },
    admissionNumber: {
      type: String,
      default: '',
      trim: true,
    },
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    patientId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    patientName: {
      type: String,
      required: true,
      trim: true,
    },
    age: {
      type: Number,
      default: 40,
    },
    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other', 'male', 'female', 'other'],
      default: 'Female',
    },
    bloodGroup: {
      type: String,
      default: 'O+',
    },
    admissionType: {
      type: String,
      enum: ['Routine', 'Emergency', 'Direct', 'OPD', 'Elective', 'Urgent'],
      default: 'Routine',
      index: true,
    },
    admissionSource: {
      type: String,
      enum: ['OPD', 'Emergency', 'Direct', 'Referral', 'Transfer'],
      default: 'Direct',
      index: true,
    },
    department: {
      type: String,
      default: 'General Medicine',
      trim: true,
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      index: true,
    },
    ward: {
      type: String,
      required: true,
      trim: true,
      default: 'General Medical Ward A',
      index: true,
    },
    room: {
      type: String,
      required: true,
      trim: true,
      default: 'Room 101',
    },
    bed: {
      type: String,
      required: true,
      trim: true,
      default: 'Bed 1',
    },
    bedType: {
      type: String,
      default: 'Standard',
      trim: true,
    },
    bedAllocationStatus: {
      type: String,
      enum: ['Allocated', 'Pending Allocation', 'Released', 'Transferred'],
      default: 'Allocated',
      index: true,
    },
    bedAllocationDate: {
      type: Date,
      default: Date.now,
    },
    bedHistory: [
      {
        ward: { type: String, trim: true },
        room: { type: String, trim: true },
        bed: { type: String, trim: true },
        bedType: { type: String, default: 'Standard' },
        allocatedAt: { type: Date, default: Date.now },
        releasedAt: { type: Date, default: null },
        reason: { type: String, default: 'Initial Allocation' },
        transferredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        transferredByName: { type: String, default: '' },
      },
    ],
    admissionDate: {
      type: Date,
      default: Date.now,
      index: true,
    },
    dischargeDate: {
      type: Date,
      default: null,
      index: true,
    },
    status: {
      type: String,
      enum: ['Admitted', 'Pending Bed', 'Under Observation', 'Discharged', 'Transferred', 'Cancelled'],
      default: 'Admitted',
      index: true,
    },
    priority: {
      type: String,
      enum: ['Normal', 'Urgent', 'Emergency'],
      default: 'Normal',
      index: true,
    },
    attendingDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    doctorName: {
      type: String,
      default: 'Dr. Sarah Jenkins (Cardiology)',
      trim: true,
    },
    referringDoctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    referringDoctorName: {
      type: String,
      default: '',
      trim: true,
    },
    assignedNurse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    nurseName: {
      type: String,
      default: '',
      trim: true,
    },
    registeredBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    registeredByName: {
      type: String,
      default: 'Reception Desk',
      trim: true,
    },
    opdVisitId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    appointment: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    emergencyVisitId: {
      type: String,
      default: '',
      trim: true,
      index: true,
    },
    diagnosis: {
      type: String,
      default: 'Under Clinical Evaluation',
      trim: true,
    },
    admissionReason: {
      type: String,
      default: '',
      trim: true,
    },
    admissionNotes: {
      type: String,
      default: '',
      trim: true,
    },
    emergencyContact: {
      name: { type: String, default: '' },
      relation: { type: String, default: '' },
      phone: { type: String, default: '' },
    },
    insurance: {
      hasInsurance: { type: Boolean, default: false },
      provider: { type: String, default: '' },
      policyNumber: { type: String, default: '' },
      preAuthStatus: {
        type: String,
        enum: ['Not Applicable', 'Pending', 'Approved', 'Rejected'],
        default: 'Not Applicable',
      },
      approvedAmount: { type: Number, default: 0 },
    },
    initialDeposit: {
      type: Number,
      default: 0,
    },
    billingStatus: {
      type: String,
      enum: ['Pending', 'Partially Paid', 'Paid', 'Covered by Insurance', 'Cleared'],
      default: 'Pending',
      index: true,
    },
    bill: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bill',
      default: null,
    },
    dischargePlanning: {
      status: {
        type: String,
        enum: ['Not Started', 'In Progress', 'Pending Clearance', 'Ready for Discharge', 'Completed'],
        default: 'Not Started',
        index: true,
      },
      expectedDischargeDate: { type: Date, default: null },
      clinicalClearance: { type: Boolean, default: false },
      billingClearance: { type: Boolean, default: false },
      dischargeSummary: { type: String, default: '' },
      dischargeReason: { type: String, default: '' },
      dischargeDestination: { type: String, default: 'Home' },
      dischargedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      dischargedByName: { type: String, default: '' },
    },
    cancellation: {
      isCancelled: { type: Boolean, default: false },
      cancelledAt: { type: Date, default: null },
      cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      cancelledByName: { type: String, default: '' },
      reason: { type: String, default: '' },
    },
    consent: {
      acknowledged: { type: Boolean, default: true },
      signedBy: { type: String, default: 'Patient' },
      signedAt: { type: Date, default: Date.now },
    },
    acuity: {
      type: String,
      enum: ['Stable', 'Monitoring', 'Post-Op', 'Critical'],
      default: 'Stable',
    },
    diet: {
      type: String,
      default: 'Regular Hospital Diet',
    },
    codeStatus: {
      type: String,
      enum: ['Full Code', 'DNR (Do Not Resuscitate)', 'DNI', 'Comfort Care'],
      default: 'Full Code',
    },
    allergies: {
      type: String,
      default: 'NKDA',
    },
    ivAccess: {
      type: String,
      default: 'Saline Lock',
    },
    foley: {
      type: String,
      default: 'No',
    },
    oxygen: {
      type: String,
      default: 'Room Air',
    },
    latestVitals: {
      bp: { type: String, default: '120/80' },
      hr: { type: Number, default: 72 },
      spo2: { type: Number, default: 98 },
      temp: { type: String, default: '98.6°F' },
      rr: { type: Number, default: 16 },
      glucose: { type: Number, default: 100 },
      painScore: { type: String, default: '0/10' },
      time: { type: String, default: '' },
      recordedAt: { type: Date, default: Date.now },
      status: { type: String, enum: ['normal', 'warning', 'critical'], default: 'normal' },
    },
    notes: {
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

// Virtual aliases for frontend component compatibility
inpatientAdmissionSchema.virtual('name').get(function () {
  return this.patientName;
});

inpatientAdmissionSchema.virtual('lastVitals').get(function () {
  return this.latestVitals;
});

inpatientAdmissionSchema.index({ admissionDate: -1, status: 1 });
inpatientAdmissionSchema.index({ hospitalBranch: 1, ward: 1, status: 1 });
inpatientAdmissionSchema.index({ status: 1, hospitalBranch: 1, assignedNurse: 1 });

inpatientAdmissionSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('InpatientAdmission', inpatientAdmissionSchema);
