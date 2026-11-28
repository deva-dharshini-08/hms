/**
 * Notification Template Model
 * 
 * Standard clinical and laboratory notification templates with safe variable placeholders.
 */

const mongoose = require('mongoose');

const notificationTemplateSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      enum: ['lab', 'radiology', 'pharmacy', 'appointment', 'billing', 'system', 'broadcast'],
      default: 'lab',
      index: true,
    },
    eventType: {
      type: String,
      required: true,
      trim: true,
    },
    channel: {
      type: String,
      enum: ['in_app', 'email', 'sms', 'push', 'all'],
      default: 'in_app',
    },
    subject: {
      type: String,
      required: true,
      trim: true,
    },
    body: {
      type: String,
      required: true,
    },
    supportedVariables: {
      type: [String],
      default: [],
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high', 'urgent'],
      default: 'medium',
    },
    actionRequired: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Built-in default seed templates
notificationTemplateSchema.statics.getDefaultTemplates = function () {
  return [
    {
      code: 'LAB_REQUEST_CREATED',
      name: 'New Lab Request Created',
      category: 'lab',
      eventType: 'lab_request',
      channel: 'in_app',
      priority: 'medium',
      subject: 'New Diagnostic Request: {{requestId}}',
      body: 'A new laboratory order {{requestId}} ({{testName}}) has been created for patient {{patientName}} by Dr. {{doctorName}}.',
      supportedVariables: ['requestId', 'testName', 'patientName', 'doctorName'],
      actionRequired: true,
    },
    {
      code: 'SAMPLE_COLLECTION_REQUIRED',
      name: 'Specimen Collection Pending',
      category: 'lab',
      eventType: 'sample_collection',
      channel: 'in_app',
      priority: 'medium',
      subject: 'Specimen Collection Pending: {{testName}}',
      body: 'Specimen collection required for {{patientName}} (MRN: {{patientMrn}}). Order: {{requestId}}, Sample Type: {{sampleType}}.',
      supportedVariables: ['requestId', 'testName', 'patientName', 'patientMrn', 'sampleType'],
      actionRequired: true,
    },
    {
      code: 'SAMPLE_REJECTED',
      name: 'Specimen Rejection & Problem Log',
      category: 'lab',
      eventType: 'sample_tracking',
      channel: 'in_app',
      priority: 'high',
      subject: 'SPECIMEN REJECTED: Order {{requestId}} ({{testName}})',
      body: 'Sample {{sampleId}} for {{patientName}} was rejected due to: {{rejectionReason}}. Phlebotomy and ordering clinician notified.',
      supportedVariables: ['requestId', 'testName', 'patientName', 'sampleId', 'rejectionReason'],
      actionRequired: true,
    },
    {
      code: 'SAMPLE_RECOLLECTION_REQUIRED',
      name: 'Sample Recollection Notice',
      category: 'lab',
      eventType: 'sample_collection',
      channel: 'in_app',
      priority: 'high',
      subject: 'Recollection Required: {{testName}} for {{patientName}}',
      body: 'Order {{requestId}} requires fresh specimen recollection. Reason: {{rejectionReason}}.',
      supportedVariables: ['requestId', 'testName', 'patientName', 'rejectionReason'],
      actionRequired: true,
    },
    {
      code: 'TEST_PROCESSING_ASSIGNED',
      name: 'Test Bench Assignment',
      category: 'lab',
      eventType: 'test_processing',
      channel: 'in_app',
      priority: 'medium',
      subject: 'Investigation Assigned: {{testName}} ({{requestId}})',
      body: 'Specimen {{sampleId}} has been assigned to technician {{technicianName}} for analytical processing on {{analyzerName}}.',
      supportedVariables: ['requestId', 'testName', 'sampleId', 'technicianName', 'analyzerName'],
      actionRequired: true,
    },
    {
      code: 'TEST_PROCESSING_COMPLETED',
      name: 'Bench Processing Completed',
      category: 'lab',
      eventType: 'test_processing',
      channel: 'in_app',
      priority: 'medium',
      subject: 'Processing Complete: {{testName}} ({{requestId}})',
      body: 'Specimen {{sampleId}} processing completed. Awaiting quantitative results entry.',
      supportedVariables: ['requestId', 'testName', 'sampleId'],
      actionRequired: true,
    },
    {
      code: 'RESULT_SUBMITTED_FOR_VERIFICATION',
      name: 'Results Submitted for Verification',
      category: 'lab',
      eventType: 'result_verification',
      channel: 'in_app',
      priority: 'medium',
      subject: 'Results Ready for Clinical Sign-Off: {{requestId}}',
      body: 'Laboratory findings for {{testName}} (Patient: {{patientName}}) have been entered and forwarded for clinical verification.',
      supportedVariables: ['requestId', 'testName', 'patientName'],
      actionRequired: true,
    },
    {
      code: 'RESULT_VERIFIED_PUBLISHED',
      name: 'Investigation Results Verified',
      category: 'lab',
      eventType: 'result_verification',
      channel: 'in_app',
      priority: 'medium',
      subject: 'Results Verified: {{testName}} for {{patientName}}',
      body: 'Diagnostic results for order {{requestId}} ({{testName}}) have been clinically verified by pathologist Dr. {{verifierName}}.',
      supportedVariables: ['requestId', 'testName', 'patientName', 'verifierName'],
      actionRequired: false,
    },
    {
      code: 'LAB_REPORT_PUBLISHED',
      name: 'Diagnostic Report Published',
      category: 'lab',
      eventType: 'lab_report',
      channel: 'all',
      priority: 'medium',
      subject: 'Official Lab Report Published: {{testName}}',
      body: 'Official diagnostic certificate {{reportNumber}} for {{testName}} has been published and is available in patient and doctor records.',
      supportedVariables: ['reportNumber', 'testName', 'patientName'],
      actionRequired: false,
    },
    {
      code: 'CRITICAL_RESULT_ALERT',
      name: 'STAT Critical Laboratory Alert',
      category: 'lab',
      eventType: 'critical_result',
      channel: 'all',
      priority: 'urgent',
      subject: 'CRITICAL LAB ALERT: {{testName}} ({{patientName}})',
      body: 'STAT PANIC VALUE DETECTED for {{patientName}} (MRN: {{patientMrn}}). Findings: {{criticalValue}}. Immediate physician review and verbal read-back required.',
      supportedVariables: ['requestId', 'testName', 'patientName', 'patientMrn', 'criticalValue'],
      actionRequired: true,
    },
    {
      code: 'CRITICAL_ALERT_ESCALATION',
      name: 'Critical Alert Escalation',
      category: 'lab',
      eventType: 'critical_result',
      channel: 'all',
      priority: 'urgent',
      subject: 'URGENT ESCALATION (Level {{level}}): {{testName}}',
      body: 'STAT escalation for order {{requestId}} - {{reason}}. Panic value unacknowledged/uncommunicated. Clinical leadership intervention required.',
      supportedVariables: ['level', 'requestId', 'testName', 'reason'],
      actionRequired: true,
    },
    {
      code: 'LAB_OPERATIONAL_BROADCAST',
      name: 'Laboratory Service Announcement',
      category: 'lab',
      eventType: 'broadcast',
      channel: 'in_app',
      priority: 'medium',
      subject: 'Lab Announcement: {{headline}}',
      body: 'Operational Notice: {{broadcastMessage}} - Effective {{effectiveDate}}.',
      supportedVariables: ['headline', 'broadcastMessage', 'effectiveDate'],
      actionRequired: false,
    },
  ];
};

module.exports = mongoose.model('NotificationTemplate', notificationTemplateSchema);

