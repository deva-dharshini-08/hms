/**
 * FaceChallenge Model
 *
 * Short-lived, single-use server-generated challenges bound to an authenticated
 * employee, hospital, and biometric action ('enroll' | 'check_in' | 'check_out')
 * to prevent HTTP payload replay attacks.
 */

const mongoose = require('mongoose');

const faceChallengeSchema = new mongoose.Schema(
  {
    nonce: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: true,
      index: true,
    },
    action: {
      type: String,
      enum: ['enroll', 'check_in', 'check_out'],
      required: true,
    },
    promptType: {
      type: String,
      default: 'blink_or_head_turn',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Auto-cleanup expired challenges 5 minutes after expiry
faceChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 300 });

module.exports = mongoose.model('FaceChallenge', faceChallengeSchema);
