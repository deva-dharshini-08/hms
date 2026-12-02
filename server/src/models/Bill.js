/**
 * Bill / Invoice Model
 * 
 * Invoices, breakdown of consultation, lab, radiology, pharmacy charges, and payment records.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const billItemSchema = new mongoose.Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['Consultation', 'Laboratory', 'Radiology', 'Pharmacy', 'Nursing', 'Bed Charge', 'Procedure', 'Registration', 'Equipment', 'Other'],
      default: 'Other',
    },
    quantity: {
      type: Number,
      default: 1,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    total: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: true }
);

const paymentRecordSchema = new mongoose.Schema(
  {
    amount: {
      type: Number,
      required: true,
    },
    paymentMethod: {
      type: String,
      default: 'Cash',
    },
    transactionId: {
      type: String,
      default: () => `TXN-BILL-${Date.now()}`,
      trim: true,
    },
    receiptNumber: {
      type: String,
      default: () => `RCPT-BILL-${Date.now().toString().slice(-6)}`,
      trim: true,
    },
    recordedBy: {
      type: String,
      default: 'Staff Cashier',
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['Completed', 'Successful', 'Pending', 'Failed', 'Cancelled'],
      default: 'Completed',
    },
    tenderAmount: {
      type: Number,
      default: 0,
    },
    changeReturned: {
      type: Number,
      default: 0,
    },
    referenceNumber: {
      type: String,
      default: '',
      trim: true,
    },
    upiProvider: {
      type: String,
      default: '',
      trim: true,
    },
    cardNetwork: {
      type: String,
      default: '',
      trim: true,
    },
    cardLast4: {
      type: String,
      default: '',
      trim: true,
    },
    posTerminalId: {
      type: String,
      default: '',
      trim: true,
    },
    bankName: {
      type: String,
      default: '',
      trim: true,
    },
    bankTransferDate: {
      type: Date,
      default: null,
    },
    counter: {
      type: String,
      default: '',
      trim: true,
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { _id: true }
);

const refundRecordSchema = new mongoose.Schema(
  {
    refundId: {
      type: String,
      required: true,
    },
    refundReceiptNumber: {
      type: String,
      default: '',
    },
    amount: {
      type: Number,
      required: true,
    },
    paymentMethod: {
      type: String,
      default: 'Cash',
    },
    reason: {
      type: String,
      required: true,
    },
    refundedAt: {
      type: Date,
      default: Date.now,
    },
    processedBy: {
      type: String,
      default: 'Staff Pharmacist',
    },
    restocked: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ['Requested', 'Under Review', 'Pending Approval', 'Approved', 'Rejected', 'Processing', 'Completed', 'Failed', 'Cancelled'],
      default: 'Requested',
    },
    paymentId: {
      type: String,
      default: '',
    },
    paymentReceiptNumber: {
      type: String,
      default: '',
    },
    originalPaymentMethod: {
      type: String,
      default: 'Cash',
    },
    originalPaymentAmount: {
      type: Number,
      default: 0,
    },
    approvedAmount: {
      type: Number,
      default: 0,
    },
    completedAmount: {
      type: Number,
      default: 0,
    },
    detailedExplanation: {
      type: String,
      default: '',
    },
    requestedBy: {
      type: String,
      default: '',
    },
    requestedAt: {
      type: Date,
      default: Date.now,
    },
    reviewedBy: {
      type: String,
      default: '',
    },
    reviewedAt: {
      type: Date,
    },
    approvedBy: {
      type: String,
      default: '',
    },
    approvedAt: {
      type: Date,
    },
    approvalRemarks: {
      type: String,
      default: '',
    },
    rejectedBy: {
      type: String,
      default: '',
    },
    rejectedAt: {
      type: Date,
    },
    rejectionReason: {
      type: String,
      default: '',
    },
    processedAt: {
      type: Date,
    },
    processingReference: {
      type: String,
      default: '',
    },
    gatewayRefundId: {
      type: String,
      default: '',
    },
    bankName: {
      type: String,
      default: '',
    },
    bankAccountLast4: {
      type: String,
      default: '',
    },
    counter: {
      type: String,
      default: '',
    },
    failureReason: {
      type: String,
      default: '',
    },
    cancelledBy: {
      type: String,
      default: '',
    },
    cancelledAt: {
      type: Date,
    },
    cancellationReason: {
      type: String,
      default: '',
    },
    supportingDocument: {
      type: String,
      default: '',
    },
    notes: {
      type: String,
      default: '',
    },
  },
  { _id: true }
);

const billSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
      index: true,
    },
    patientName: {
      type: String,
      trim: true,
      default: 'Walk-in Customer',
    },
    patientId: {
      type: String,
      trim: true,
      default: 'HMS-P-GENERAL',
    },
    patientPhone: {
      type: String,
      trim: true,
      default: '',
    },
    invoiceNumber: {
      type: String,
      required: [true, 'Invoice number is required'],
      unique: true,
      trim: true,
    },
    billDate: {
      type: Date,
      default: Date.now,
    },
    dueDate: {
      type: Date,
      default: () => new Date(Date.now() + 7 * 24 * 3600 * 1000),
    },
    prescriptionId: {
      type: String,
      default: '',
      index: true,
    },
    dispensationId: {
      type: String,
      default: '',
      index: true,
    },
    report: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'RadiologyReport',
      default: null,
      index: true,
    },
    radiologyRequestId: {
      type: String,
      default: '',
      index: true,
      trim: true,
    },
    studyId: {
      type: String,
      default: '',
      index: true,
      trim: true,
    },
    appointmentId: {
      type: String,
      default: '',
      index: true,
      trim: true,
    },
    opdVisitId: {
      type: String,
      default: '',
      index: true,
      trim: true,
    },
    admissionId: {
      type: String,
      default: '',
      index: true,
      trim: true,
    },
    admission: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'InpatientAdmission',
      default: null,
      index: true,
    },
    billingType: {
      type: String,
      enum: ['OPD', 'IPD', 'Pharmacy', 'Radiology', 'Laboratory', 'Emergency', 'General'],
      default: 'OPD',
      index: true,
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      default: null,
      index: true,
    },
    departmentName: {
      type: String,
      default: '',
      trim: true,
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    doctorName: {
      type: String,
      default: '',
      trim: true,
    },
    modality: {
      type: String,
      default: '',
      index: true,
      trim: true,
    },
    procedureName: {
      type: String,
      default: '',
      trim: true,
    },
    branchCode: {
      type: String,
      default: 'MAIN-01',
      index: true,
      trim: true,
    },
    invoiceStatus: {
      type: String,
      enum: ['Draft', 'Issued', 'Partially Paid', 'Paid', 'Overdue', 'Cancelled', 'Voided', 'Refunded', 'Partially Refunded'],
      default: 'Issued',
      index: true,
    },
    cancellationReason: {
      type: String,
      default: '',
      trim: true,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelledBy: {
      type: String,
      default: '',
      trim: true,
    },
    reminders: [
      {
        sentAt: { type: Date, default: Date.now },
        sentBy: { type: String, default: '' },
        channel: { type: String, default: 'Email' },
        notes: { type: String, default: '' },
      },
    ],
    items: [billItemSchema],
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    discount: {
      type: Number,
      default: 0,
      min: 0,
    },
    discountReason: {
      type: String,
      default: '',
    },
    discountApprovedBy: {
      type: String,
      default: '',
    },
    discounts: [
      {
        type: {
          type: String,
          enum: ['Percentage', 'Fixed', 'Concession'],
          default: 'Fixed',
        },
        value: { type: Number, default: 0 },
        amount: { type: Number, default: 0 },
        reason: { type: String, default: '' },
        appliedBy: { type: String, default: '' },
        approvedBy: { type: String, default: '' },
        appliedAt: { type: Date, default: Date.now },
      },
    ],
    insurance: {
      hasInsurance: { type: Boolean, default: false },
      provider: { type: String, default: '', trim: true },
      policyNumber: { type: String, default: '', trim: true },
      claimReference: { type: String, default: '', trim: true },
      claimAmount: { type: Number, default: 0 },
      approvedAmount: { type: Number, default: 0 },
      rejectedAmount: { type: Number, default: 0 },
      claimStatus: {
        type: String,
        enum: ['None', 'Pending', 'Approved', 'Partially Approved', 'Rejected', 'Settled'],
        default: 'None',
      },
      settlementStatus: {
        type: String,
        enum: ['Unsettled', 'In Process', 'Settled', 'Disputed'],
        default: 'Unsettled',
      },
      preAuthStatus: {
        type: String,
        enum: ['Not Applicable', 'Pending', 'Approved', 'Rejected'],
        default: 'Not Applicable',
      },
    },
    tax: {
      type: Number,
      default: 0,
      min: 0,
    },
    netAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    refundAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    paymentStatus: {
      type: String,
      enum: ['Pending', 'Unpaid', 'Partially Paid', 'Paid', 'Cancelled', 'Refunded', 'Partially Refunded'],
      default: 'Unpaid',
      index: true,
    },
    paymentHistory: [paymentRecordSchema],
    refundHistory: [refundRecordSchema],
    createdBy: {
      type: String,
      default: 'Staff Pharmacist',
    },
    notes: {
      type: String,
      default: '',
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: false,
    },
    hospitalBranch: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalBranch',
      required: false,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

// Virtual for pending balance
billSchema.virtual('pendingAmount').get(function () {
  const pending = this.netAmount - (this.paidAmount || 0) + (this.refundAmount || 0);
  return pending > 0 ? pending : 0;
});

// Virtual for billNumber alias
billSchema.virtual('billNumber').get(function () {
  return this.invoiceNumber;
});

billSchema.index({ patient: 1, createdAt: -1 });
billSchema.index({ status: 1, createdAt: -1 });

billSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Bill', billSchema);
