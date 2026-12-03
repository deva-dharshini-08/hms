/**
 * Attendance QR Token Model
 *
 * Stores short-lived, single-use dynamic QR nonces scoped to a hospital
 * for secure staff/doctor check-in and check-out verification.
 */

const mongoose = require('mongoose');

const attendanceQrTokenSchema = new mongoose.Schema(
  {
    nonce: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    hospital: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HospitalSetting',
      required: true,
      index: true,
    },
    issuedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    action: {
      type: String,
      enum: ['any', 'check_in', 'check_out'],
      default: 'any',
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    usedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    usedAction: {
      type: String,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

// Automatically clean up expired QR nonces 5 minutes after expiry
attendanceQrTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 300 });

module.exports = mongoose.model('AttendanceQrToken', attendanceQrTokenSchema);
