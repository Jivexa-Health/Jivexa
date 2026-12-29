const mongoose = require('mongoose');

const OTP_PURPOSES = [
  'signup_verification',
  'email_verification',
  'login_otp',
  'login_2fa',
  'password_reset'
];

const emailOtpSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => new mongoose.Types.ObjectId().toString()
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true
    },
    userId: {
      type: String,
      default: '',
      index: true
    },
    purpose: {
      type: String,
      enum: OTP_PURPOSES,
      default: 'signup_verification',
      index: true
    },
    // Bcrypt hash of the 6-digit OTP; plaintext code is never stored in DB
    codeHash: {
      type: String,
      required: true
    },
    attempts: {
      type: Number,
      default: 0
    },
    maxAttempts: {
      type: Number,
      default: 5
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true
    },
    resendAvailableAt: {
      type: Date,
      required: true
    },
    used: {
      type: Boolean,
      default: false,
      index: true
    },
    usedAt: {
      type: Date,
      default: null
    },
    invalidatedAt: {
      type: Date,
      default: null
    },
    invalidatedReason: {
      type: String,
      default: ''
    },
    registrationConsumedAt: {
      type: Date,
      default: null
    },
    requestIp: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

emailOtpSchema.index({ email: 1, purpose: 1, used: 1, createdAt: -1 });
// Automatically purge stale OTP audit records after 24 hours
emailOtpSchema.index({ createdAt: 1 }, { expireAfterSeconds: 86400 });

module.exports = mongoose.model('EmailOtp', emailOtpSchema);
module.exports.OTP_PURPOSES = OTP_PURPOSES;
