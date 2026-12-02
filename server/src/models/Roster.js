/**
 * Roster Model
 * 
 * Manages hospital department and branch shift rosters, scheduling periods,
 * draft/published lifecycle, and revision history.
 */

const mongoose = require('mongoose');
const demoMarkerPlugin = require('./plugins/demoMarker.plugin');

const rosterSchema = new mongoose.Schema(
  {
    rosterId: {
      type: String,
      unique: true,
      required: true,
      trim: true,
      index: true,
    },
    title: {
      type: String,
      required: [true, 'Roster title is required'],
      trim: true,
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
      default: 'All Departments',
      trim: true,
      index: true,
    },
    startDate: {
      type: Date,
      required: [true, 'Roster start date is required'],
      index: true,
    },
    endDate: {
      type: Date,
      required: [true, 'Roster end date is required'],
      index: true,
    },
    startDateStr: {
      type: String, // 'YYYY-MM-DD'
      index: true,
    },
    endDateStr: {
      type: String, // 'YYYY-MM-DD'
      index: true,
    },
    periodType: {
      type: String,
      enum: ['weekly', 'monthly', 'custom'],
      default: 'weekly',
    },
    status: {
      type: String,
      enum: ['draft', 'under_review', 'published', 'archived'],
      default: 'draft',
      index: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
    publishedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    revisionHistory: [
      {
        version: { type: Number, default: 1 },
        changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        changedAt: { type: Date, default: Date.now },
        changeSummary: { type: String, default: '' },
      },
    ],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

rosterSchema.index({ hospital: 1, department: 1, startDate: 1, endDate: 1 });
rosterSchema.index({ hospital: 1, status: 1 });

rosterSchema.plugin(demoMarkerPlugin);

module.exports = mongoose.model('Roster', rosterSchema);

