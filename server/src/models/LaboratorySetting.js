/**
 * Laboratory Setting Model
 * 
 * Manages clinical laboratory operational policies, specimen tracking prefixes,
 * verification workflow guards, digital report layouts, notification triggers,
 * and hospital department affiliations.
 * 
 * Fully isolated by hospital tenant and branch code.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const laboratorySettingSchema = new mongoose.Schema(
  {
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: [true, 'Associated hospital reference is required'],
      index: true,
    },
    branchCode: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      uppercase: true,
      index: true,
    },

    // ── SECTION A: GENERAL LABORATORY CONFIGURATION ──
    general: {
      labName: {
        type: String,
        default: 'Central Diagnostic Laboratory',
        trim: true,
      },
      labCode: {
        type: String,
        default: 'LAB-MAIN',
        trim: true,
        uppercase: true,
      },
      contactEmail: {
        type: String,
        default: 'lab@centralhospital.org',
        trim: true,
        lowercase: true,
      },
      contactPhone: {
        type: String,
        default: '+1 (800) 555-4820',
        trim: true,
      },
      location: {
        type: String,
        default: 'Ground Floor, Clinical Wing B',
        trim: true,
      },
      accreditation: {
        type: String,
        default: 'ISO 15189:2022 / CAP Accredited',
        trim: true,
      },
      workingDays: {
        type: [String],
        default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
      },
      openingTime: {
        type: String,
        default: '07:00 AM',
        trim: true,
      },
      closingTime: {
        type: String,
        default: '10:00 PM',
        trim: true,
      },
      timezone: {
        type: String,
        default: 'America/New_York',
        trim: true,
      },
      dateFormat: {
        type: String,
        default: 'DD/MM/YYYY',
        trim: true,
      },
      timeFormat: {
        type: String,
        default: '12h',
        trim: true,
      },
      defaultLanguage: {
        type: String,
        default: 'en',
        trim: true,
      },
    },

    // ── SECTION B: LABORATORY WORKFLOW SETTINGS ──
    workflow: {
      allowNewOrders: {
        type: Boolean,
        default: true,
      },
      defaultPriority: {
        type: String,
        enum: ['Routine', 'Urgent', 'Stat'],
        default: 'Routine',
      },
      requestPrefix: {
        type: String,
        default: 'LR-',
        trim: true,
        uppercase: true,
      },
      requireSampleCollectionFirst: {
        type: Boolean,
        default: true,
      },
      requireSampleAcceptance: {
        type: Boolean,
        default: true,
      },
      autoAssignTechnician: {
        type: Boolean,
        default: false,
      },
      requireVerificationBeforeReport: {
        type: Boolean,
        default: true,
      },
      autoPublishVerifiedReports: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION C: SAMPLE COLLECTION & TRACKING ──
    sampleTracking: {
      sampleIdPrefix: {
        type: String,
        default: 'SMP-',
        trim: true,
        uppercase: true,
      },
      barcodeFormat: {
        type: String,
        enum: ['CODE128', 'QR', 'DATAMATRIX'],
        default: 'CODE128',
      },
      autoPrintLabels: {
        type: Boolean,
        default: false,
      },
      requireRejectionReason: {
        type: Boolean,
        default: true,
      },
      allowRecollection: {
        type: Boolean,
        default: true,
      },
      trackStorageLocation: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION D: TEST PROCESSING WORKSTATION ──
    testProcessing: {
      defaultProcessingPriority: {
        type: String,
        enum: ['Normal', 'High', 'Emergency'],
        default: 'Normal',
      },
      requireProcessingNotes: {
        type: Boolean,
        default: false,
      },
      tatBreachAlertMinutes: {
        type: Number,
        default: 120,
        min: 10,
        max: 1440,
      },
      trackHoldDelays: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION E: RESULTS & VERIFICATION SETTINGS ──
    resultsVerification: {
      allowTechnicianEntry: {
        type: Boolean,
        default: true,
      },
      requireCommentsOnAbnormal: {
        type: Boolean,
        default: true,
      },
      preventSelfVerification: {
        type: Boolean,
        default: true, // Separation of duties
      },
      criticalAlertIntegration: {
        type: Boolean,
        default: true, // Mandatory clinical safety policy
      },
      highlightAbnormalValues: {
        type: Boolean,
        default: true,
      },
      allowedVerificationRoles: {
        type: [String],
        default: ['doctor', 'hospital_admin', 'super_admin'],
      },
    },

    // ── SECTION F: LAB REPORTS & PDF SETTINGS ──
    labReports: {
      headerTitle: {
        type: String,
        default: 'HMS CENTRAL DIAGNOSTIC HOSPITAL',
        trim: true,
      },
      subHeaderTitle: {
        type: String,
        default: 'DEPARTMENT OF LABORATORY MEDICINE & CLINICAL PATHOLOGY',
        trim: true,
      },
      footerDisclaimer: {
        type: String,
        default: 'This diagnostic report is verified by certified medical laboratory professionals and electronically authenticated.',
        trim: true,
      },
      showHospitalLogo: {
        type: Boolean,
        default: true,
      },
      showTechnicianSignature: {
        type: Boolean,
        default: true,
      },
      reportNumberFormat: {
        type: String,
        default: 'REP-YYYY-XXXX',
        trim: true,
      },
      allowPatientPortalDownload: {
        type: Boolean,
        default: true,
      },
      allowDoctorPortalAccess: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION G: NOTIFICATIONS & CLINICAL ALERTS ──
    notifications: {
      notifyOnOrderAssignment: {
        type: Boolean,
        default: true,
      },
      notifyOnSampleReceived: {
        type: Boolean,
        default: true,
      },
      notifyOnCriticalResult: {
        type: Boolean,
        default: true, // Mandatory
      },
      notifyOnReportPublication: {
        type: Boolean,
        default: true,
      },
      channels: {
        inApp: { type: Boolean, default: true },
        email: { type: Boolean, default: true },
        sms: { type: Boolean, default: false },
      },
    },

    // ── SECTION H: BILLING & PRICING INTEGRATION ──
    billing: {
      billingIntegrationActive: {
        type: Boolean,
        default: true,
      },
      defaultBillingCategory: {
        type: String,
        default: 'Laboratory Diagnostics',
        trim: true,
      },
      pricingSource: {
        type: String,
        default: 'TestCatalog',
        trim: true,
      },
      requirePaymentBeforeCollection: {
        type: Boolean,
        default: false,
      },
    },

    // ── SECTION I: SECURITY & ACCESS CONTROL ──
    security: {
      enforceSeparationOfDuties: {
        type: Boolean,
        default: true,
      },
      auditAllChanges: {
        type: Boolean,
        default: true,
      },
      allowTechnicianProfileEdit: {
        type: Boolean,
        default: true,
      },
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedByEmail: {
      type: String,
      default: '',
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index to ensure uniqueness per hospital branch
laboratorySettingSchema.index({ hospital: 1, branchCode: 1 }, { unique: true });

laboratorySettingSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('LaboratorySetting', laboratorySettingSchema);

