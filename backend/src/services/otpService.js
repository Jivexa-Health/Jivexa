const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// Security Configuration
const OTP_EXPIRATION_MINUTES = 5; // 5-minute validity window
const OTP_MAX_ATTEMPTS = 5; // Max 5 verification attempts per OTP
const OTP_RESEND_COOLDOWN_SECONDS = 60; // 60-second cooldown between dispatches

const ALLOWED_OTP_PURPOSES = new Set([
  'signup_verification',
  'email_verification',
  'login_otp',
  'login_2fa',
  'password_reset'
]);

const normalizeOtpPurpose = (purpose) => {
  const clean = String(purpose || 'signup_verification').trim().toLowerCase();
  return ALLOWED_OTP_PURPOSES.has(clean) ? clean : 'signup_verification';
};

/**
 * Generates a cryptographically secure 6-digit numeric OTP string.
 */
const generate6DigitOTP = () => {
  const num = crypto.randomInt(100000, 1000000);
  return num.toString();
};

/**
 * Generates prefix-based unique distinguishable role ID.
 */
const generateRoleId = (role) => {
  const dateStr = new Date().toISOString().slice(0, 7).replace('-', '');
  const randomSuffix = crypto.randomBytes(3).toString('hex').toUpperCase();

  const prefixMap = {
    PATIENT: 'PAT',
    DOCTOR: 'DOC',
    AMBULANCE_PARTNER: 'AMB',
    PHARMACY: 'PHR',
    ADMIN: 'ADM'
  };

  const prefix = prefixMap[role] || 'JXV';
  return `${prefix}-${dateStr}-${randomSuffix}`;
};

/**
 * Computes remaining resend cooldown in whole seconds (0 when ready).
 */
const getCooldownRemainingSeconds = (resendAvailableAt, nowMs = Date.now()) => {
  if (!resendAvailableAt) return 0;
  const availableMs = new Date(resendAvailableAt).getTime();
  if (Number.isNaN(availableMs) || availableMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((availableMs - nowMs) / 1000));
};

/**
 * Creates hashed OTP metadata scoped by purpose with 5-min expiry and 60s cooldown.
 */
const createOTPEntry = async (purpose = 'signup_verification') => {
  const normalizedPurpose = normalizeOtpPurpose(purpose);
  const plainOtp = generate6DigitOTP();
  const salt = await bcrypt.genSalt(10);
  const otpHash = await bcrypt.hash(plainOtp, salt);

  const now = Date.now();
  const expiresAt = new Date(now + OTP_EXPIRATION_MINUTES * 60 * 1000);
  const resendAvailableAt = new Date(now + OTP_RESEND_COOLDOWN_SECONDS * 1000);

  return {
    plainOtp,
    otpHash,
    purpose: normalizedPurpose,
    expiresAt,
    resendAvailableAt,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS
  };
};

/**
 * Verifies an entered 6-digit OTP code against a stored hashed OTP record.
 */
const verifyOTPEntry = async (storedOtpMeta, enteredCode, expectedPurpose = 'signup_verification') => {
  if (!storedOtpMeta || !storedOtpMeta.codeHash) {
    return {
      valid: false,
      reason: 'NO_OTP_RECORD',
      message: 'No active verification code found. Please request a new code.'
    };
  }

  if (storedOtpMeta.used) {
    return {
      valid: false,
      reason: 'OTP_ALREADY_USED',
      message: 'This verification code has already been used or invalidated. Please request a new code.'
    };
  }

  const normalizedExpected = normalizeOtpPurpose(expectedPurpose);
  const storedPurpose = storedOtpMeta.purpose ? normalizeOtpPurpose(storedOtpMeta.purpose) : normalizedExpected;
  const verificationCompatible =
    storedPurpose === normalizedExpected ||
    (['signup_verification', 'email_verification'].includes(storedPurpose) &&
      ['signup_verification', 'email_verification'].includes(normalizedExpected));

  if (!verificationCompatible) {
    return {
      valid: false,
      reason: 'SCOPE_MISMATCH',
      message: 'Security validation error: Code was not issued for this verification action.'
    };
  }

  const maxAttempts = Number(storedOtpMeta.maxAttempts) || OTP_MAX_ATTEMPTS;

  // Check Expiration Window (5 minutes)
  if (Date.now() > new Date(storedOtpMeta.expiresAt).getTime()) {
    return {
      valid: false,
      reason: 'EXPIRED',
      message: 'This verification code has expired. Please request a new 6-digit code.'
    };
  }

  // Check Maximum Attempts Limit (5 attempts)
  if ((storedOtpMeta.attempts || 0) >= maxAttempts) {
    return {
      valid: false,
      reason: 'MAX_ATTEMPTS_EXCEEDED',
      attemptsRemaining: 0,
      message: 'Maximum verification attempts reached. This code has been invalidated — please request a new code.'
    };
  }

  const cleanCode = String(enteredCode || '').trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    const remaining = maxAttempts - ((storedOtpMeta.attempts || 0) + 1);
    return {
      valid: false,
      reason: 'INVALID_FORMAT',
      attemptsRemaining: remaining > 0 ? remaining : 0,
      message: 'Please enter a valid 6-digit numeric verification code.'
    };
  }

  // Timing-resistant bcrypt comparison against stored salted hash
  const isMatch = await bcrypt.compare(cleanCode, storedOtpMeta.codeHash);
  if (!isMatch) {
    const remaining = maxAttempts - ((storedOtpMeta.attempts || 0) + 1);
    return {
      valid: false,
      reason: remaining <= 0 ? 'MAX_ATTEMPTS_EXCEEDED' : 'INVALID_CODE',
      attemptsRemaining: remaining > 0 ? remaining : 0,
      message: remaining > 0
        ? `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        : 'Too many invalid attempts. This verification code has been invalidated — please request a new code.'
    };
  }

  return {
    valid: true,
    message: 'Verification code verified successfully.'
  };
};

/**
 * Helper to mask an email address e.g. "doctor@example.com" -> "d***r@example.com"
 */
const maskEmail = (email) => {
  if (!email || !email.includes('@')) return email;
  const [local, domain] = email.split('@');
  if (local.length <= 2) {
    return `${local[0]}*@${domain}`;
  }
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
};

module.exports = {
  generate6DigitOTP,
  generateRoleId,
  createOTPEntry,
  verifyOTPEntry,
  maskEmail,
  normalizeOtpPurpose,
  getCooldownRemainingSeconds,
  OTP_RESEND_COOLDOWN_SECONDS,
  OTP_EXPIRATION_MINUTES,
  OTP_MAX_ATTEMPTS
};
