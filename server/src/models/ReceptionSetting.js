/**
 * Reception & Front Desk Setting Model
 * 
 * Manages front-desk operational policies, workstation configurations,
 * registration requirements, queue rules, check-in validation,
 * notification preferences, and billing coordination defaults.
 * 
 * Fully isolated by hospital tenant and branch code.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const receptionSettingSchema = new mongoose.Schema(
  {
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      default: null,
      index: true,
    },
    branchCode: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      uppercase: true,
      index: true,
    },

    // ── SECTION 3: RECEPTION & FRONT DESK WORKSTATION ──
    workstation: {
      deskNumber: {
        type: String,
        default: 'Desk-01 (Main Lobby)',
        trim: true,
      },
      defaultDepartment: {
        type: String,
        default: 'General Medicine',
        trim: true,
      },
      defaultDoctor: {
        type: String,
        default: '',
        trim: true,
      },
      defaultViewTab: {
        type: String,
        default: 'overview',
        trim: true,
      },
      autoOpenTokenOnCheckIn: {
        type: Boolean,
        default: true,
      },
      enableSoundAlerts: {
        type: Boolean,
        default: true,
      },
      refreshIntervalSeconds: {
        type: Number,
        default: 30,
        min: 10,
        max: 300,
      },
      tablePageSize: {
        type: Number,
        default: 15,
        min: 5,
        max: 100,
      },
      searchMinChars: {
        type: Number,
        default: 2,
        min: 1,
        max: 10,
      },
      allowQuickWalkIn: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION 4: PATIENT REGISTRATION SETTINGS ──
    patientRegistration: {
      requireNationalId: {
        type: Boolean,
        default: true,
      },
      requireInsurance: {
        type: Boolean,
        default: false,
      },
      requireEmergencyContact: {
        type: Boolean,
        default: true,
      },
      requireBloodGroup: {
        type: Boolean,
        default: false,
      },
      requireAddress: {
        type: Boolean,
        default: true,
      },
      checkDuplicatePhone: {
        type: Boolean,
        default: true,
      },
      checkDuplicateNationalId: {
        type: Boolean,
        default: true,
      },
      enforceConsentConfirmation: {
        type: Boolean,
        default: true,
      },
      defaultCountryCode: {
        type: String,
        default: '+1',
        trim: true,
      },
    },

    // ── SECTION 5: APPOINTMENT SETTINGS (FRONT DESK OVERRIDES) ──
    appointments: {
      defaultSlotDurationMinutes: {
        type: Number,
        default: 30,
        min: 10,
        max: 120,
      },
      allowOverbooking: {
        type: Boolean,
        default: false,
      },
      allowWalkInScheduling: {
        type: Boolean,
        default: true,
      },
      reminderLeadHours: {
        type: Number,
        default: 24,
        min: 1,
        max: 72,
      },
      cancellationNoticeHours: {
        type: Number,
        default: 2,
        min: 0,
        max: 48,
      },
      autoConfirmBooking: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION 6: CHECK-IN & CHECK-OUT SETTINGS ──
    checkInOut: {
      preventDuplicateCheckIn: {
        type: Boolean,
        default: true,
      },
      enforceConsultationCompleteBeforeCheckOut: {
        type: Boolean,
        default: true,
      },
      autoAssignQueueToken: {
        type: Boolean,
        default: true,
      },
      printBadgeOnCheckIn: {
        type: Boolean,
        default: false,
      },
      allowEarlyCheckInMinutes: {
        type: Number,
        default: 60,
        min: 0,
        max: 240,
      },
      allowLateCheckInMinutes: {
        type: Number,
        default: 30,
        min: 0,
        max: 180,
      },
    },

    // ── SECTION 7: QUEUE & TOKEN SETTINGS ──
    queue: {
      tokenPrefix: {
        type: String,
        default: 'TK-',
        trim: true,
      },
      vipTokenPrefix: {
        type: String,
        default: 'VIP-',
        trim: true,
      },
      emergencyTokenPrefix: {
        type: String,
        default: 'EMG-',
        trim: true,
      },
      enableEmergencyPriority: {
        type: Boolean,
        default: true,
      },
      autoCallNextPatient: {
        type: Boolean,
        default: false,
      },
      displayWaitTimeEstimate: {
        type: Boolean,
        default: true,
      },
      audioChimeOnCall: {
        type: Boolean,
        default: true,
      },
      maxQueueSizePerDoctor: {
        type: Number,
        default: 50,
        min: 5,
        max: 200,
      },
    },

    // ── SECTION 8: NOTIFICATION SETTINGS ──
    notifications: {
      inAppAlerts: {
        type: Boolean,
        default: true,
      },
      emailNotifications: {
        type: Boolean,
        default: true,
      },
      smsCriticalAlerts: {
        type: Boolean,
        default: true,
      },
      pushNotifications: {
        type: Boolean,
        default: false,
      },
      alertOnPatientArrival: {
        type: Boolean,
        default: true,
      },
      alertOnDoctorDelay: {
        type: Boolean,
        default: true,
      },
      alertOnEmergencyAdmission: {
        type: Boolean,
        default: true,
      },
      alertOnPaymentDue: {
        type: Boolean,
        default: true,
      },
    },

    // ── SECTION 9: BILLING COORDINATION SETTINGS ──
    billing: {
      defaultPaymentMethod: {
        type: String,
        default: 'Cash',
        enum: ['Cash', 'Card', 'Insurance', 'UPI / QR', 'Bank Transfer', 'Cheque'],
      },
      allowDiscountCoordination: {
        type: Boolean,
        default: false,
      },
      maxDiscountPercent: {
        type: Number,
        default: 10,
        min: 0,
        max: 50,
      },
      requireReceiptPrint: {
        type: Boolean,
        default: true,
      },
      enforceFullPaymentBeforeDischarge: {
        type: Boolean,
        default: true,
      },
      receiptTemplate: {
        type: String,
        default: 'Standard Thermal 80mm',
        trim: true,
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
receptionSettingSchema.index({ hospital: 1, branchCode: 1 });

/**
 * Helper to retrieve or initialize settings for a given hospital & branch
 */
receptionSettingSchema.statics.getOrCreateSettings = async function (hospitalId, branchCode = 'MAIN-01') {
  let settings = await this.findOne({
    ...(hospitalId ? { hospital: hospitalId } : {}),
    branchCode,
  });

  if (!settings) {
    settings = await this.create({
      hospital: hospitalId || null,
      branchCode,
    });
  }

  return settings;
};

receptionSettingSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('ReceptionSetting', receptionSettingSchema);

