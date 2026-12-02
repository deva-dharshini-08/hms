/**
 * Surgical Team Model
 * 
 * Manages reusable surgical team definitions, specialized surgical units,
 * team leaders (primary surgeons), member roles, and assignment history.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const surgicalTeamSchema = new mongoose.Schema(
  {
    teamCode: {
      type: String,
      required: [true, 'Team code is required'],
      trim: true,
      uppercase: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, 'Team name is required'],
      trim: true,
      maxlength: [100, 'Team name cannot exceed 100 characters'],
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: [true, 'Hospital reference is required'],
      index: true,
    },
    hospitalBranch: {
      type: String,
      default: 'MAIN-01',
      trim: true,
      index: true,
    },
    department: {
      type: String,
      required: [true, 'Department / Specialty is required'],
      trim: true,
      index: true,
    },
    specialty: {
      type: String,
      default: '',
      trim: true,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    teamLeader: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Team leader / Primary surgeon is required'],
      index: true,
    },
    teamLeaderName: {
      type: String,
      required: true,
      trim: true,
    },
    members: [
      {
        staff: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
        staffName: {
          type: String,
          required: true,
          trim: true,
        },
        employeeId: {
          type: String,
          default: '',
          trim: true,
        },
        role: {
          type: String,
          required: true,
          trim: true,
          enum: [
            'primary_surgeon',
            'assistant_surgeon',
            'anesthetist',
            'scrub_nurse',
            'circulating_nurse',
            'ot_nurse',
            'ot_technician',
            'anesthesia_technician',
            'support_staff',
          ],
        },
        roleDisplayName: {
          type: String,
          default: '',
        },
        department: {
          type: String,
          default: '',
        },
        isPrimary: {
          type: Boolean,
          default: false,
        },
        joinedAt: {
          type: Date,
          default: Date.now,
        },
      },
    ],
    memberHistory: [
      {
        action: {
          type: String,
          enum: ['added', 'removed', 'replaced', 'role_changed'],
          default: 'added',
        },
        staff: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
        },
        staffName: { type: String, default: '' },
        role: { type: String, default: '' },
        previousStaff: {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          default: null,
        },
        previousStaffName: { type: String, default: '' },
        reason: { type: String, default: '' },
        changedAt: { type: Date, default: Date.now },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        changerName: { type: String, default: 'System' },
      },
    ],
    effectiveDate: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ['active', 'inactive', 'on_hold', 'disbanded'],
      default: 'active',
      index: true,
    },
    isTemplate: {
      type: Boolean,
      default: true,
    },
    surgeriesCount: {
      type: Number,
      default: 0,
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
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

surgicalTeamSchema.index({ hospital: 1, hospitalBranch: 1, status: 1 });
surgicalTeamSchema.index({ hospital: 1, teamCode: 1 }, { unique: true });
surgicalTeamSchema.index({ hospital: 1, department: 1 });
surgicalTeamSchema.index({ hospital: 1, teamLeader: 1 });
surgicalTeamSchema.index({ 'members.staff': 1 });

surgicalTeamSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('SurgicalTeam', surgicalTeamSchema);

