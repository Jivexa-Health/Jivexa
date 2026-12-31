const config = require('../config/env');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { MongoDb, isDatabaseConnected } = require('../services/mongoDbService');
const { registerAtomicAccountWithProfile, applyAdditionalRoleWithProfile } = require('../services/identityRegistrationService');
const {
  DEFAULT_SLOT_DURATION_MINUTES,
  DEFAULT_WORKING_DAYS,
  validateAndNormalizeAvailabilitySchedule,
  deriveLegacySummaryFields,
  normalizeBlockedDates
} = require('../services/doctorScheduleService');
const { getUserRoles } = require('../middleware/authMiddleware');
const User = require('../models/User');
const HealthId = require('../models/HealthId');
const { parseUserAgent, getClientIp, getApproximateLocation, formatLastActive } = require('../utils/deviceDetector');
const { signupSchema, loginSchema, updateProfileSchema, changePasswordSchema } = require('../validators/userValidators');
const {
  sendOTPEmail,
  sendPasswordResetEmail,
  resendVerificationEmail
} = require('../services/emailService');
const { recordAuditLog } = require('../services/auditService');
const {
  createOTPEntry,
  verifyOTPEntry,
  maskEmail,
  generateRoleId,
  normalizeOtpPurpose,
  getCooldownRemainingSeconds,
  OTP_EXPIRATION_MINUTES,
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS
} = require('../services/otpService');

const JWT_SECRET = config.auth.jwtSecret;
const MAX_FAILED_LOGINS = 5;
const LOCK_TIME_MS = 15 * 60 * 1000; // 15-minute lockout

// Canonical Health ID generator for JIVEXA Health OS patients
const generateCanonicalHealthId = () => {
  const numPart = Math.floor(100000 + Math.random() * 900000);
  return `JIV-${new Date().getFullYear()}-${numPart}`;
};

// Controlled by OTP_ENABLED flag or automatically active whenever BREVO_API_KEY is configured
const isOtpEnabled = () => {
  return config.auth.otpEnabled;
};

const rollbackRegistrationArtifacts = async ({ userRecord, patientProfile, doctorProfile }) => {
  try {
    const uid = userRecord ? String(userRecord._id || userRecord.id || '') : '';
    if (uid && MongoDb.healthIds?.findOne) {
      const hid = await MongoDb.healthIds.findOne({ userId: uid }).catch(() => null);
      if (hid?._id || hid?.id) {
        await MongoDb.healthIds.deleteById(String(hid._id || hid.id)).catch(() => {});
      }
    }
    if (patientProfile?._id || patientProfile?.id) {
      await MongoDb.patients.deleteById(String(patientProfile._id || patientProfile.id)).catch(() => {});
    }
    if (doctorProfile?._id || doctorProfile?.id) {
      await MongoDb.doctors.deleteById(String(doctorProfile._id || doctorProfile.id)).catch(() => {});
    }
    if (uid) {
      await MongoDb.otps.invalidatePending(userRecord.email, null, 'SIGNUP_ROLLED_BACK').catch(() => {});
      await MongoDb.users.deleteById(uid).catch(() => {});
    }
  } catch (rollbackErr) {
    console.error('[Auth Rollback Error]:', rollbackErr?.message || rollbackErr);
  }
};

/**
 * Issues a fresh 6-digit hashed OTP record, invalidates previous pending codes,
 * enforces the 60-second resend cooldown, and sends via Brevo Transactional Email API.
 */
const issueAndSendEmailOtp = async ({
  user = null,
  email,
  purpose = 'signup_verification',
  req = null,
  enforceCooldown = true
}) => {
  const cleanEmail = String(email || user?.email || '').trim().toLowerCase();
  const normalizedPurpose = normalizeOtpPurpose(purpose);
  const masked = maskEmail(cleanEmail);

  const latestOtp = await MongoDb.otps.findLatest(cleanEmail, normalizedPurpose);
  if (enforceCooldown && latestOtp && latestOtp.resendAvailableAt && latestOtp.invalidatedReason !== 'DELIVERY_FAILED') {
    const retryAfterSeconds = getCooldownRemainingSeconds(latestOtp.resendAvailableAt);
    if (retryAfterSeconds > 0) {
      const remainingExpirySeconds = latestOtp.expiresAt
        ? Math.max(0, Math.ceil((new Date(latestOtp.expiresAt).getTime() - Date.now()) / 1000))
        : OTP_EXPIRATION_MINUTES * 60;
      return {
        success: false,
        code: 'OTP_COOLDOWN_ACTIVE',
        status: 429,
        retryAfterSeconds,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        expiresInSeconds: remainingExpirySeconds,
        maskedEmail: masked,
        error: `Please wait ${retryAfterSeconds} second${retryAfterSeconds === 1 ? '' : 's'} before requesting another verification code.`
      };
    }
  }

  // Invalidate any older unused OTPs for this email + purpose before generating a replacement
  await MongoDb.otps.invalidatePending(cleanEmail, normalizedPurpose, 'SUPERSEDED');

  const otpEntry = await createOTPEntry(normalizedPurpose);
  const createdOtp = await MongoDb.otps.create({
    email: cleanEmail,
    userId: user && (user._id || user.id) ? String(user._id || user.id) : '',
    purpose: normalizedPurpose,
    codeHash: otpEntry.otpHash,
    attempts: 0,
    maxAttempts: OTP_MAX_ATTEMPTS,
    expiresAt: otpEntry.expiresAt,
    resendAvailableAt: otpEntry.resendAvailableAt,
    used: false,
    requestIp: req ? getClientIp(req) : ''
  });

  const emailDispatch = await sendOTPEmail({
    email: cleanEmail,
    name: user?.name || user?.fullName || '',
    otpCode: otpEntry.plainOtp,
    purpose: normalizedPurpose,
    expiresInMinutes: OTP_EXPIRATION_MINUTES
  });

  if (!emailDispatch.success) {
    await MongoDb.otps.invalidatePending(cleanEmail, normalizedPurpose, 'DELIVERY_FAILED').catch(() => {});
    return {
      success: false,
      code: emailDispatch.code || 'EMAIL_DELIVERY_FAILED',
      status: emailDispatch.status === 401 || emailDispatch.status === 403 ? 502 : 503,
      error: emailDispatch.error || 'Unable to send verification code email right now.'
    };
  }

  return {
    success: true,
    otpId: String(createdOtp._id || createdOtp.id || ''),
    purpose: normalizedPurpose,
    email: cleanEmail,
    maskedEmail: masked,
    expiresInSeconds: OTP_EXPIRATION_MINUTES * 60,
    cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    messageId: emailDispatch.messageId || null
  };
};

const generatePreSignupVerificationToken = ({ email, otpId }) => {
  const secretKey = config.auth.jwtSecret;
  if (!secretKey) {
    throw new Error('JWT secret key is not configured in backend environment');
  }
  return jwt.sign(
    {
      type: 'pre_signup_email_verification',
      email: String(email || '').trim().toLowerCase(),
      otpId: String(otpId || '')
    },
    secretKey,
    { expiresIn: '15m' }
  );
};

const verifyPreSignupVerificationProof = async (req, cleanEmail) => {
  const rawToken = String(req.body?.emailVerificationToken || req.body?.verificationToken || '').trim();
  if (!rawToken) {
    return {
      valid: false,
      status: 403,
      code: 'EMAIL_VERIFICATION_REQUIRED',
      error: 'Please verify your email address with a 6-digit OTP before creating your account.'
    };
  }

  let decoded = null;
  try {
    decoded = jwt.verify(rawToken, config.auth.jwtSecret);
  } catch (err) {
    return {
      valid: false,
      status: 403,
      code: 'EMAIL_VERIFICATION_INVALID',
      error: 'Email verification session has expired or is invalid. Please verify your email with a new OTP.'
    };
  }

  if (
    !decoded ||
    decoded.type !== 'pre_signup_email_verification' ||
    String(decoded.email || '').trim().toLowerCase() !== cleanEmail ||
    !decoded.otpId
  ) {
    return {
      valid: false,
      status: 403,
      code: 'EMAIL_VERIFICATION_INVALID',
      error: 'Email verification does not match this email address. Please verify the current email with OTP.'
    };
  }

  const otpRecord = await MongoDb.otps.findById(decoded.otpId);
  if (
    !otpRecord ||
    String(otpRecord.email || '').trim().toLowerCase() !== cleanEmail ||
    otpRecord.used !== true ||
    otpRecord.invalidatedReason !== 'VERIFIED' ||
    otpRecord.registrationConsumedAt
  ) {
    return {
      valid: false,
      status: 403,
      code: 'EMAIL_VERIFICATION_REQUIRED',
      error: 'Email verification is invalid or has already been used. Please verify your email with a new OTP.'
    };
  }

  return { valid: true, otpId: String(otpRecord._id || otpRecord.id) };
};

// Unique session identifier generator
const generateSessionId = () => {
  return `sess_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
};

// Record an authenticated login session in MongoDB
const recordLoginSession = async (user, req) => {
  try {
    if (!req || (!isDatabaseConnected() && (!MongoDb || !MongoDb.isAvailable()))) return null;
    const sessionId = generateSessionId();
    const ua = (req.headers && req.headers['user-agent']) || '';
    const parsedUa = parseUserAgent(ua);
    const ip = getClientIp(req);
    const location = getApproximateLocation(ip);

    await MongoDb.sessions.create({
      sessionId,
      userId: String(user._id || user.id),
      device: parsedUa.formatted,
      browser: parsedUa.browser,
      os: parsedUa.os,
      deviceType: parsedUa.deviceType,
      ip,
      location,
      userAgent: ua.slice(0, 500),
      isRevoked: false,
      createdAt: new Date(),
      lastActive: new Date(),
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    });

    return sessionId;
  } catch (err) {
    console.warn('[Session Tracking Notice]: Could not persist login session:', err.message);
    return null;
  }
};

// Helper to generate signed JWT token with optional sessionId binding
const generateToken = (id, email, role, name, roleId, sessionId = null) => {
  const secretKey = config.auth.jwtSecret;
  if (!secretKey) {
    throw new Error('JWT secret key is not configured in backend environment');
  }
  const payload = { id, email, role, name, roleId };
  if (sessionId) {
    payload.sessionId = sessionId;
  }
  return jwt.sign(
    payload,
    secretKey,
    { expiresIn: '7d' }
  );
};

// Cookie configuration options
const getCookieOptions = () => ({
  httpOnly: true,
  secure: config.server.isProduction,
  sameSite: config.server.isProduction ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
});

const buildPatientRegistrationPayloads = (body = {}, { name, cleanEmail, roleId, generatedHealthId, age = null, fallbackPhone = '' }) => {
  const rawAllergies = body.allergies;
  const allergiesArr = Array.isArray(rawAllergies)
    ? rawAllergies.map((a) => String(a).trim()).filter(Boolean)
    : typeof rawAllergies === 'string' && rawAllergies.trim()
      ? rawAllergies.split(',').map((a) => a.trim()).filter(Boolean)
      : [];
  const rawEmerg = body.emergencyContacts || (body.emergencyContact ? [body.emergencyContact] : []);
  const phoneVal = body.phone || body.phoneNumber || fallbackPhone || '';
  const patientPayload = {
    patientId: roleId,
    healthId: generatedHealthId || '',
    fullName: name,
    email: cleanEmail,
    dateOfBirth: body.dateOfBirth || body.dob || '',
    gender: body.gender || '',
    phone: phoneVal,
    address: body.address || '',
    bloodGroup: body.bloodGroup || '',
    emergencyContacts: Array.isArray(rawEmerg) ? rawEmerg.filter((c) => c && typeof c === 'object') : [],
    allergies: allergiesArr,
    medicalProfile: {
      age: age !== undefined ? age : null,
      ...(body.medicalProfile && typeof body.medicalProfile === 'object' ? body.medicalProfile : {})
    }
  };
  const healthIdPayload = generatedHealthId
    ? {
        healthId: generatedHealthId,
        fullName: name,
        email: cleanEmail,
        phoneNumber: phoneVal,
        dateOfBirth: body.dateOfBirth || body.dob || '2000-01-01',
        gender: body.gender || 'Unspecified',
        bloodGroup: body.bloodGroup || 'O+',
        emergencyContact: body.emergencyContact || {},
        healthProfile: body.healthProfile || {}
      }
    : null;
  return { patientPayload, healthIdPayload };
};

const buildDoctorRegistrationPayloads = (body = {}, { name, cleanEmail, roleId, fallbackPhone = '' }) => {
  const incomingProf = body.professionalDetails || {};
  const spec = String(incomingProf.specialization || body.specialization || '').trim();
  const quals = String(incomingProf.qualifications || incomingProf.qualification || body.qualifications || body.qualification || '').trim();
  const exp = Number(incomingProf.experienceYears ?? incomingProf.experience ?? body.experienceYears ?? body.experience ?? 0);
  const fee = Number(incomingProf.consultationFee ?? body.consultationFee ?? 500);
  const clinicName = String(incomingProf.clinicName || incomingProf.hospitalName || body.clinicName || body.hospitalName || '').trim();
  const clinicAddress = String(incomingProf.clinicAddress || body.clinicAddress || body.clinicDetails || '').trim();
  const city = String(incomingProf.city || body.city || '').trim();
  const state = String(incomingProf.state || body.state || '').trim();
  const pincode = String(incomingProf.pincode || body.pincode || '').trim();
  const nmcNum = String(
    incomingProf.nmcRegistrationNumber ||
      incomingProf.registrationNumber ||
      incomingProf.medicalRegistrationNumber ||
      body.nmcRegistrationNumber ||
      body.registrationNumber ||
      body.medicalRegistrationNumber ||
      ''
  ).trim();
  const council = String(
    incomingProf.stateMedicalCouncil ||
      incomingProf.registrationAuthority ||
      body.stateMedicalCouncil ||
      body.registrationAuthority ||
      'State Medical Council'
  ).trim();
  const phoneVal = String(body.phone || body.phoneNumber || fallbackPhone || '').trim();

  let location = undefined;
  const lat = incomingProf.latitude ?? body.latitude;
  const lng = incomingProf.longitude ?? body.longitude;
  if (lat !== undefined && lng !== undefined && !isNaN(Number(lat)) && !isNaN(Number(lng))) {
    location = { type: 'Point', coordinates: [Number(lng), Number(lat)] };
  } else if (incomingProf.location?.coordinates && Array.isArray(incomingProf.location.coordinates) && incomingProf.location.coordinates.length === 2) {
    location = {
      type: 'Point',
      coordinates: [Number(incomingProf.location.coordinates[0]), Number(incomingProf.location.coordinates[1])]
    };
  }

  if (!phoneVal) {
    return {
      error: 'Doctor registration requires a valid phone number.'
    };
  }

  const hasCompletedProfileFields = Boolean(quals && spec && nmcNum && (clinicName || clinicAddress));
  const onboardingComplete = hasCompletedProfileFields;
  const onboardingStep = onboardingComplete ? 'COMPLETED' : 'PROFILE';

  const cTypes = Array.isArray(incomingProf.consultationTypes) && incomingProf.consultationTypes.length > 0
    ? incomingProf.consultationTypes
    : ['In-Person', 'Video'];
  const langs = Array.isArray(incomingProf.languages) && incomingProf.languages.length > 0
    ? incomingProf.languages
    : ['English'];

  const incomingSchedule = incomingProf.availabilitySchedule || body.availabilitySchedule;
  const incomingBlockedDates = incomingProf.blockedDates ?? body.blockedDates;
  const explicitLegacySlots = Array.isArray(incomingProf.availableSlots) && incomingProf.availableSlots.length > 0 && !incomingSchedule;

  let availabilitySchedule = undefined;
  let blockedDates = [];
  let availDays = [];
  let availSlots = [];
  let availText = '';
  let slotMins = Number(incomingProf.slotDurationMinutes ?? body.slotDurationMinutes) || DEFAULT_SLOT_DURATION_MINUTES;

  if (explicitLegacySlots) {
    availDays = Array.isArray(incomingProf.availableDays) && incomingProf.availableDays.length > 0
      ? incomingProf.availableDays
      : DEFAULT_WORKING_DAYS;
    availSlots = incomingProf.availableSlots;
    availText = incomingProf.availabilityText || `${availDays.join(', ')} (9:00 AM - 8:00 PM)`;
    if (incomingBlockedDates !== undefined) {
      const blockedCheck = normalizeBlockedDates(incomingBlockedDates);
      if (blockedCheck.error) return { error: blockedCheck.error };
      blockedDates = blockedCheck.blockedDates;
    }
  } else {
    const scheduleSeed = incomingSchedule
      ? incomingSchedule
      : {
          ...(Array.isArray(incomingProf.availableDays) && incomingProf.availableDays.length > 0
            ? { workingDays: incomingProf.availableDays }
            : {}),
          slotDurationMinutes: slotMins
        };
    const scheduleCheck = validateAndNormalizeAvailabilitySchedule(scheduleSeed, null, {
      slotDurationMinutes: incomingProf.slotDurationMinutes ?? body.slotDurationMinutes,
      blockedDates: incomingBlockedDates
    });
    if (scheduleCheck.error) {
      return { error: scheduleCheck.error };
    }
    availabilitySchedule = scheduleCheck.schedule;
    blockedDates = scheduleCheck.blockedDates;
    const derived = deriveLegacySummaryFields(availabilitySchedule);
    availDays = derived.availableDays;
    availSlots = derived.availableSlots;
    slotMins = derived.slotDurationMinutes;
    availText = incomingProf.availabilityText || derived.availabilityText;
  }

  const verificationDocs = Array.isArray(body.verificationDocuments)
    ? body.verificationDocuments
    : Array.isArray(incomingProf.verificationDocuments)
      ? incomingProf.verificationDocuments
      : [];

  const professionalDetails = {
    specialization: spec,
    qualifications: quals,
    experienceYears: Number.isFinite(exp) ? exp : 0,
    nmcRegistrationNumber: nmcNum,
    stateMedicalCouncil: council,
    consultationFee: Number.isFinite(fee) ? fee : 500,
    consultationTypes: cTypes,
    clinicName,
    clinicAddress,
    city,
    state,
    pincode,
    ...(location ? { location } : {}),
    availableDays: availDays,
    availableSlots: availSlots,
    availabilityText: availText,
    slotDurationMinutes: slotMins,
    ...(availabilitySchedule ? { availabilitySchedule } : {}),
    blockedDates,
    about: incomingProf.about || '',
    languages: langs
  };

  const doctorVerification = {
    status: 'PENDING',
    submittedForVerification: onboardingComplete,
    submittedAt: onboardingComplete ? new Date() : null,
    nmcRegistrationNumber: nmcNum,
    stateMedicalCouncil: council,
    verificationDocuments: verificationDocs,
    verifiedAt: null,
    verifiedBy: '',
    rejectionReason: ''
  };

  const doctorPayload = {
    doctorId: roleId,
    fullName: name,
    email: cleanEmail,
    phone: phoneVal,
    specialization: spec,
    qualification: quals,
    medicalRegistrationNumber: nmcNum,
    registrationAuthority: council,
    experience: Number.isFinite(exp) ? exp : 0,
    consultationFee: Number.isFinite(fee) ? fee : 500,
    clinicName,
    clinicAddress,
    city,
    state,
    pincode,
    ...(location ? { location } : {}),
    consultationTypes: cTypes,
    availableDays: availDays,
    availableSlots: availSlots,
    availabilityText: availText,
    slotDurationMinutes: slotMins,
    ...(availabilitySchedule ? { availabilitySchedule } : {}),
    blockedDates,
    about: incomingProf.about || body.about || '',
    languages: langs,
    onboarded: onboardingComplete,
    onboardingStep,
    submittedForVerificationAt: onboardingComplete ? new Date() : null,
    verificationStatus: 'PENDING',
    verificationDocuments: verificationDocs,
    verificationHistory: [],
    approvedAt: null,
    approvedBy: '',
    rejectionReason: ''
  };

  return {
    phoneVal,
    onboarded: onboardingComplete,
    onboardingStep,
    professionalDetails,
    doctorVerification,
    doctorPayload
  };
};

// Unified Atomic Registration Handler (serves /register/patient, /register/doctor, and /signup)
const executeUnifiedRegistration = async (req, res, forcedRole = null) => {
  try {
    const bodyToValidate = forcedRole ? { ...req.body, role: forcedRole } : req.body;
    const validationResult = signupSchema.safeParse(bodyToValidate);
    if (!validationResult.success) {
      const issues = validationResult.error.issues || [];
      const firstError = issues[0]?.message || 'Invalid input data';
      return res.status(400).json({
        success: false,
        error: firstError,
        message: firstError,
        details: issues
      });
    }

    const { name, age, email, password, role } = validationResult.data;
    const userRole = forcedRole || (role || 'PATIENT').toUpperCase();
    if (userRole === 'ADMIN' || userRole === 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'Public administrator registration is disabled. Admin accounts can only be provisioned by an authorized Super Admin.',
        message: 'Public administrator registration is disabled. Admin accounts can only be provisioned by an authorized Super Admin.'
      });
    }
    if (userRole === 'AMBULANCE_PARTNER' || userRole === 'PHARMACY') {
      return res.status(403).json({
        success: false,
        error: `${userRole === 'AMBULANCE_PARTNER' ? 'Ambulance' : 'Pharmacy'} registration is coming soon and currently inactive.`,
        message: `${userRole === 'AMBULANCE_PARTNER' ? 'Ambulance' : 'Pharmacy'} registration is coming soon and currently inactive.`
      });
    }

    const platformSettings = MongoDb.systemSettings?.get
      ? await MongoDb.systemSettings.get().catch(() => null)
      : null;
    if (userRole === 'PATIENT' && platformSettings?.allowPatientRegistration === false) {
      return res.status(403).json({
        success: false,
        error: 'Patient registration is temporarily paused by system administration.'
      });
    }
    if (userRole === 'DOCTOR' && platformSettings?.allowDoctorRegistration === false) {
      return res.status(403).json({
        success: false,
        error: 'Doctor registration is temporarily paused by system administration.'
      });
    }

    const cleanEmail = email.toLowerCase().trim();

    // Global Email Uniqueness Check (ONE EMAIL = ONE ACCOUNT = ONE USER ID)
    const existingUser = await MongoDb.users.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        code: 'EMAIL_ALREADY_REGISTERED',
        error: 'This email is already registered with Jivexa Health. Please log in using your existing account.',
        message: 'This email is already registered with Jivexa Health. Please log in using your existing account.'
      });
    }

    const otpRequiredOnSignup = isOtpEnabled();

    // Validate Doctor fields before verifying/consuming OTP proof so incomplete forms don't burn verification
    let patientPayload = null;
    let healthIdPayload = null;
    let doctorPayload = null;

    // Generate Prefix-Based Unique Distinguishable Role ID
    const roleId = generateRoleId(userRole);
    const canonicalUserId = `JIV-USER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const generatedHealthId = userRole === 'PATIENT' ? generateCanonicalHealthId() : undefined;

    if (userRole === 'PATIENT') {
      const patBuilt = buildPatientRegistrationPayloads(req.body, {
        name,
        cleanEmail,
        roleId,
        generatedHealthId,
        age
      });
      patientPayload = patBuilt.patientPayload;
      healthIdPayload = patBuilt.healthIdPayload;
    } else if (userRole === 'DOCTOR') {
      const docBuilt = buildDoctorRegistrationPayloads(req.body, {
        name,
        cleanEmail,
        roleId
      });
      if (docBuilt.error) {
        return res.status(400).json({
          success: false,
          error: docBuilt.error,
          message: docBuilt.error
        });
      }
      doctorPayload = docBuilt;
    }

    // Strictly enforce server-side Email OTP verification BEFORE creating any account in MongoDB
    let verifiedOtpProofId = null;
    if (otpRequiredOnSignup) {
      const verificationCheck = await verifyPreSignupVerificationProof(req, cleanEmail);
      if (!verificationCheck.valid) {
        return res.status(verificationCheck.status || 403).json({
          success: false,
          code: verificationCheck.code,
          requireEmailConfirmation: true,
          requireOtp: true,
          email: cleanEmail,
          error: verificationCheck.error,
          message: verificationCheck.error
        });
      }
      verifiedOtpProofId = verificationCheck.otpId;
    }

    // Hash password with bcrypt (12 rounds)
    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(password, salt);

    const userProfilePayload = {
      userId: canonicalUserId,
      roleId,
      name,
      fullName: name,
      email: cleanEmail,
      normalizedEmail: cleanEmail,
      password: hashedPassword,
      role: userRole,
      roles: [userRole],
      roleStatuses: { [userRole]: userRole === 'DOCTOR' ? 'PENDING' : 'ACTIVE' },
      age: age !== undefined ? age : null,
      dob: req.body.dob || req.body.dateOfBirth || '',
      gender: req.body.gender || '',
      address: req.body.address || '',
      phone: req.body.phone || req.body.phoneNumber || '',
      ...(generatedHealthId ? { healthId: generatedHealthId } : {}),
      emailVerified: true,
      verified: true,
      isActive: true,
      accountStatus: userRole === 'PATIENT' ? 'ACTIVE' : 'PENDING_VERIFICATION',
      onboarded: userRole === 'DOCTOR' && doctorPayload ? Boolean(doctorPayload.onboarded) : true,
      ...(userRole === 'DOCTOR' && doctorPayload?.onboardingStep ? { onboardingStep: doctorPayload.onboardingStep } : {}),
      notificationPreferences: { inApp: true, email: true, appointmentReminders: true },
      privacySettings: { shareHealthSummaryOnBooking: false, allowEmergencyLookup: true, consentLogsEnabled: true },
      usage: { tokenUsed: 0, tokenLimit: 10000, totalTokenUsed: 0 }
    };

    if (userRole === 'DOCTOR' && doctorPayload) {
      userProfilePayload.phone = doctorPayload.phoneVal;
      userProfilePayload.professionalDetails = doctorPayload.professionalDetails;
      userProfilePayload.doctorVerification = doctorPayload.doctorVerification;
      doctorPayload = doctorPayload.doctorPayload;
    }

    const { user: userRecord, patientProfile, doctorProfile } = await registerAtomicAccountWithProfile({
      userPayload: userProfilePayload,
      patientPayload,
      doctorPayload,
      healthIdPayload
    });

    if (verifiedOtpProofId) {
      await MongoDb.otps.markRegistrationConsumedAtomic(verifiedOtpProofId).catch(() => {});
    }

    // 4. Record initial login session for registering device
    const sessionId = await recordLoginSession(userRecord, req);

    await recordAuditLog({
      actorId: userRecord._id || userRecord.id,
      actorRole: userRole,
      action: `${userRole}_REGISTER`,
      targetType: 'User',
      targetId: userRecord._id || userRecord.id,
      details: {
        userId: userRecord.userId || canonicalUserId,
        email: cleanEmail,
        patientProfileId: patientProfile?._id ? String(patientProfile._id) : null,
        doctorProfileId: doctorProfile?._id ? String(doctorProfile._id) : null
      },
      req
    });

    // 5. Generate JWT auth token & set HTTP-only cookie
    const token = generateToken(
      userRecord._id || userRecord.id,
      userRecord.email,
      userRecord.role,
      userRecord.name,
      userRecord.roleId,
      sessionId
    );

    res.cookie('token', token, getCookieOptions());

    const safeUser = userRecord.toAuthJSON ? userRecord.toAuthJSON() : { ...userRecord };
    return res.status(201).json({
      success: true,
      requireEmailConfirmation: false,
      requireOtp: false,
      token,
      sessionId,
      email: cleanEmail,
      message: 'Account created successfully!',
      user: safeUser,
      ...(patientProfile ? { patientProfile: patientProfile.toJSON ? patientProfile.toJSON() : patientProfile } : {}),
      ...(doctorProfile ? { doctorProfile: doctorProfile.toJSON ? doctorProfile.toJSON() : doctorProfile } : {})
    });
  } catch (error) {
    if (error.code === 11000 || (error.name === 'MongoServerError' && error.code === 11000)) {
      return res.status(409).json({
        success: false,
        code: 'EMAIL_ALREADY_REGISTERED',
        error: 'This email is already registered with Jivexa Health. Please log in using your existing account.',
        message: 'This email is already registered with Jivexa Health. Please log in using your existing account.'
      });
    }
    console.error('[Backend Auth Signup Error]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server authentication error'
    });
  }
};

const registerUser = (req, res) => executeUnifiedRegistration(req, res, null);
const registerPatient = (req, res) => executeUnifiedRegistration(req, res, 'PATIENT');
const registerDoctor = (req, res) => executeUnifiedRegistration(req, res, 'DOCTOR');

// @desc    Dispatch or Resend Email Verification / Login OTP via Brevo Transactional Email API
// @route   POST /api/auth/send-otp, POST /api/auth/resend-verification, POST /api/auth/resend-otp
// @access  Public / Private
const sendOTP = async (req, res) => {
  try {
    const rawEmail = req.body?.email || req.user?.email;
    if (!rawEmail) {
      return res.status(400).json({ success: false, error: 'Email address is required to send verification code.' });
    }

    const cleanEmail = String(rawEmail).toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const requestedPurpose = normalizeOtpPurpose(
      req.body?.purpose || req.body?.otpPurpose || (req.path.includes('login') ? 'login_otp' : 'signup_verification')
    );

    if (!isOtpEnabled()) {
      if (req.path.includes('verification')) {
        const resendResult = await resendVerificationEmail(cleanEmail);
        return res.status(resendResult.success ? 200 : 400).json(resendResult);
      }
      return res.status(403).json({
        success: false,
        code: 'OTP_DISABLED',
        error: 'Email OTP verification is currently disabled on this server.'
      });
    }

    const targetUser = await MongoDb.users.findOne({ email: cleanEmail });
    const isPreSignupEligible = requestedPurpose === 'signup_verification' || requestedPurpose === 'email_verification';

    if (!targetUser) {
      if (!isPreSignupEligible) {
        return res.status(404).json({
          success: false,
          code: 'USER_NOT_FOUND',
          error: 'No account found with this email address. Please sign up first.'
        });
      }
    } else {
      if (targetUser.accountStatus === 'SUSPENDED' || targetUser.isActive === false) {
        return res.status(403).json({ success: false, error: 'This account has been suspended.' });
      }

      if (['ADMIN', 'SUPER_ADMIN'].includes(String(targetUser.role || '').toUpperCase())) {
        return res.status(403).json({ success: false, error: 'Administrators must authenticate via the Admin Portal.' });
      }

      if (isPreSignupEligible) {
        if (
          req.body?.preSignup === true ||
          (targetUser.emailVerified === true && targetUser.accountStatus !== 'PENDING_EMAIL_VERIFICATION')
        ) {
          return res.status(409).json({
            success: false,
            code: 'EMAIL_ALREADY_REGISTERED',
            error: 'This email is already registered with Jivexa Health. Please log in using your existing account.'
          });
        }
      }

      if (requestedPurpose === 'login_2fa') {
        const recent2fa = await MongoDb.otps.findLatest(cleanEmail, 'login_2fa');
        const withinChallengeWindow =
          recent2fa && recent2fa.createdAt && Date.now() - new Date(recent2fa.createdAt).getTime() <= 15 * 60 * 1000;
        const isOwner = req.user && String(req.user._id || req.user.id) === String(targetUser._id || targetUser.id);
        if (!isOwner && !withinChallengeWindow) {
          return res.status(403).json({
            success: false,
            code: 'PASSWORD_REQUIRED_FIRST',
            error: 'Please verify your password before requesting a two-factor authentication code.'
          });
        }
      }
    }

    const otpDispatch = await issueAndSendEmailOtp({
      user: targetUser || { name: String(req.body?.name || '').trim() },
      email: cleanEmail,
      purpose: requestedPurpose,
      req,
      enforceCooldown: true
    });

    if (!otpDispatch.success) {
      if (otpDispatch.code === 'OTP_COOLDOWN_ACTIVE' && otpDispatch.retryAfterSeconds) {
        res.set('Retry-After', String(otpDispatch.retryAfterSeconds));
      }
      return res.status(otpDispatch.status || 400).json({
        success: false,
        code: otpDispatch.code,
        retryAfterSeconds: otpDispatch.retryAfterSeconds,
        cooldownSeconds: otpDispatch.cooldownSeconds,
        maskedEmail: otpDispatch.maskedEmail,
        error: otpDispatch.error,
        message: otpDispatch.error
      });
    }

    await recordAuditLog({
      actorId: targetUser ? (targetUser._id || targetUser.id) : cleanEmail,
      actorRole: targetUser ? targetUser.role : 'GUEST',
      action: targetUser ? 'OTP_DISPATCHED' : 'PRE_SIGNUP_OTP_DISPATCHED',
      targetType: 'User',
      targetId: targetUser ? (targetUser._id || targetUser.id) : cleanEmail,
      details: {
        purpose: otpDispatch.purpose,
        maskedEmail: otpDispatch.maskedEmail
      },
      req
    });

    return res.status(200).json({
      success: true,
      preRegistration: !targetUser,
      otpPurpose: otpDispatch.purpose,
      email: cleanEmail,
      maskedEmail: otpDispatch.maskedEmail,
      expiresInSeconds: otpDispatch.expiresInSeconds,
      cooldownSeconds: otpDispatch.cooldownSeconds,
      message: `Verification code sent to ${otpDispatch.maskedEmail}. Code is valid for ${OTP_EXPIRATION_MINUTES} minutes.`
    });
  } catch (error) {
    console.error('[Send OTP Error]:', error?.message || error);
    return res.status(500).json({ success: false, error: 'Error sending verification code email.' });
  }
};

// @desc    Verify 6-digit Email OTP (Signup verification, Login OTP, 2FA, or Password Reset verification)
// @route   POST /api/auth/verify-otp, POST /api/auth/check-verification
// @access  Public / Private
const verifyOTP = async (req, res) => {
  try {
    const { email, code, token: inputToken, purpose, otpPurpose } = req.body;
    if (!email && !req.user?.email) {
      return res.status(400).json({ success: false, error: 'Email address is required' });
    }

    const cleanEmail = String(email || req.user?.email || '').trim().toLowerCase();
    const requestedPurpose = normalizeOtpPurpose(purpose || otpPurpose || 'signup_verification');
    let targetUser = await MongoDb.users.findOne({ email: cleanEmail });

    const isPreSignupPurpose =
      !targetUser && (requestedPurpose === 'signup_verification' || requestedPurpose === 'email_verification');

    if (!targetUser && !isPreSignupPurpose) {
      return res.status(404).json({ success: false, error: 'User account not found' });
    }

    if (targetUser) {
      if (targetUser.accountStatus === 'SUSPENDED' || targetUser.isActive === false) {
        return res.status(403).json({ success: false, error: 'This account has been suspended.' });
      }

      if (['ADMIN', 'SUPER_ADMIN'].includes(String(targetUser.role || '').toUpperCase())) {
        return res.status(403).json({ success: false, error: 'Administrators must authenticate via the Admin Portal.' });
      }
    }

    const otpCode = String(code || inputToken || '').trim();
    const isAuthenticatedOwner =
      Boolean(targetUser) &&
      req.user &&
      String(req.user._id || req.user.id) === String(targetUser._id || targetUser.id);

    if (!isOtpEnabled()) {
      if (!targetUser || !isAuthenticatedOwner) {
        // Security: Never mint JWT or bypass verification when OTP is disabled
        return res.status(403).json({
          success: false,
          error: 'OTP authentication is disabled. Please sign in with your email and password.'
        });
      }
      targetUser.emailVerified = true;
      targetUser.verified = true;
      targetUser.otpDetails = null;
      await targetUser.save();
      const token = generateToken(
        targetUser._id || targetUser.id,
        targetUser.email,
        targetUser.role,
        targetUser.name,
        targetUser.roleId
      );
      res.cookie('token', token, getCookieOptions());
      return res.status(200).json({
        success: true,
        message: `Email verified successfully! Unique Role ID: ${targetUser.roleId}`,
        token,
        user: targetUser.toAuthJSON ? targetUser.toAuthJSON() : targetUser
      });
    }

    if (!/^\d{6}$/.test(otpCode)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_OTP_FORMAT',
        error: 'Please enter a valid 6-digit numeric verification code.'
      });
    }

    let activeOtp = await MongoDb.otps.findLatestActive(cleanEmail, requestedPurpose);
    if (!activeOtp && requestedPurpose === 'signup_verification') {
      activeOtp = await MongoDb.otps.findLatestActive(cleanEmail, 'email_verification');
    } else if (!activeOtp && requestedPurpose === 'email_verification') {
      activeOtp = await MongoDb.otps.findLatestActive(cleanEmail, 'signup_verification');
    }

    if (!activeOtp) {
      const latestOtp = await MongoDb.otps.findLatest(cleanEmail, requestedPurpose);
      if (latestOtp?.invalidatedReason === 'MAX_ATTEMPTS_EXCEEDED') {
        return res.status(400).json({
          success: false,
          code: 'MAX_ATTEMPTS_EXCEEDED',
          attemptsRemaining: 0,
          error: 'Too many verification attempts. This code has been invalidated — please request a new code.'
        });
      }
      if (latestOtp?.invalidatedReason === 'VERIFIED' || latestOtp?.used) {
        return res.status(400).json({
          success: false,
          code: 'OTP_ALREADY_USED',
          error: 'This verification code has already been used or invalidated. Please request a new code.'
        });
      }
      return res.status(400).json({
        success: false,
        code: 'NO_OTP_RECORD',
        error: 'No active verification code found. Please request a new 6-digit code.'
      });
    }

    const otpResult = await verifyOTPEntry(activeOtp, otpCode, activeOtp.purpose || requestedPurpose);
    if (!otpResult.valid) {
      if (['INVALID_CODE', 'INVALID_FORMAT'].includes(otpResult.reason)) {
        await MongoDb.otps.recordFailedAttempt(activeOtp._id || activeOtp.id);
      } else if (otpResult.reason === 'EXPIRED' || otpResult.reason === 'MAX_ATTEMPTS_EXCEEDED') {
        await MongoDb.otps.invalidatePending(cleanEmail, activeOtp.purpose, otpResult.reason);
      }

      await recordAuditLog({
        actorId: targetUser ? (targetUser._id || targetUser.id) : cleanEmail,
        actorRole: targetUser ? targetUser.role : 'GUEST',
        action: targetUser ? 'OTP_VERIFY_FAILED' : 'PRE_SIGNUP_OTP_VERIFY_FAILED',
        targetType: 'User',
        targetId: targetUser ? (targetUser._id || targetUser.id) : cleanEmail,
        details: {
          purpose: activeOtp.purpose,
          reason: otpResult.reason
        },
        req
      });

      return res.status(400).json({
        success: false,
        code: otpResult.reason,
        attemptsRemaining: otpResult.attemptsRemaining,
        error: otpResult.message,
        message: otpResult.message
      });
    }

    // Consume OTP atomically to prevent race-condition replay attacks
    const consumedOtp = await MongoDb.otps.markUsedAtomic(
      activeOtp._id || activeOtp.id,
      'VERIFIED',
      activeOtp.maxAttempts || OTP_MAX_ATTEMPTS
    );
    if (!consumedOtp) {
      return res.status(400).json({
        success: false,
        code: 'OTP_ALREADY_USED',
        error: 'This verification code has already been used or expired. Please request a new code.'
      });
    }

    await MongoDb.otps.invalidatePending(cleanEmail, activeOtp.purpose, 'VERIFIED').catch(() => {});

    // Pre-signup path: user account has not been created yet; return signed verification proof
    if (!targetUser) {
      const verificationToken = generatePreSignupVerificationToken({
        email: cleanEmail,
        otpId: String(consumedOtp._id || consumedOtp.id)
      });

      await recordAuditLog({
        actorId: cleanEmail,
        actorRole: 'GUEST',
        action: 'PRE_SIGNUP_OTP_VERIFIED',
        targetType: 'EmailOtp',
        targetId: String(consumedOtp._id || consumedOtp.id),
        details: { purpose: activeOtp.purpose },
        req
      });

      return res.status(200).json({
        success: true,
        verified: true,
        preRegistration: true,
        otpPurpose: activeOtp.purpose,
        email: cleanEmail,
        verificationToken,
        expiresInSeconds: 15 * 60,
        message: 'Email verified successfully! Complete your registration to create your account.'
      });
    }

    targetUser.emailVerified = true;
    targetUser.verified = true;
    targetUser.otpDetails = null;
    targetUser.failedLoginAttempts = 0;
    targetUser.lockUntil = null;

    if (!targetUser.roleId) {
      targetUser.roleId = generateRoleId(targetUser.role);
    }

    const activeRoleUpper = String(targetUser.role || 'PATIENT').toUpperCase();
    if (activeRoleUpper === 'DOCTOR') {
      const approved = targetUser.doctorVerification?.status === 'APPROVED';
      targetUser.accountStatus = approved ? 'VERIFIED' : 'PENDING_VERIFICATION';
    } else {
      targetUser.accountStatus = 'ACTIVE';
      if (!targetUser.roleStatuses || typeof targetUser.roleStatuses !== 'object') {
        targetUser.roleStatuses = {};
      }
      targetUser.roleStatuses[activeRoleUpper] = 'ACTIVE';
    }

    await targetUser.save();

    const sessionId = await recordLoginSession(targetUser, req);

    await recordAuditLog({
      actorId: targetUser._id || targetUser.id,
      actorRole: targetUser.role,
      action: `${targetUser.role}_OTP_VERIFIED`,
      targetType: 'User',
      targetId: targetUser._id || targetUser.id,
      details: { purpose: activeOtp.purpose },
      req
    });

    const token = generateToken(
      targetUser._id || targetUser.id,
      targetUser.email,
      targetUser.role,
      targetUser.name,
      targetUser.roleId,
      sessionId
    );

    res.cookie('token', token, getCookieOptions());

    const userAuthData = targetUser.toAuthJSON ? targetUser.toAuthJSON() : targetUser;

    return res.status(200).json({
      success: true,
      otpPurpose: activeOtp.purpose,
      message: `Email verified successfully! Welcome to Jivexa Health OS.`,
      token,
      sessionId,
      user: userAuthData
    });
  } catch (error) {
    console.error('[Verify OTP Error]:', error?.message || error);
    return res.status(500).json({ success: false, error: 'Server error verifying OTP' });
  }
};

// @desc    Submit Stage 2 Professional Verification Credentials (Authenticated Doctor Only)
// @route   POST /api/auth/submit-verification
// @access  Private
const sanitizeVerificationDocuments = (docs) => {
  if (!Array.isArray(docs)) return [];
  return docs
    .slice(0, 10)
    .filter((doc) => doc && typeof doc === 'object')
    .map((doc, idx) => ({
      id: String(doc.id || `doc_${Date.now()}_${idx}`),
      name: String(doc.name || doc.fileName || `Credential Document ${idx + 1}`).trim().slice(0, 160),
      type: String(doc.type || doc.documentType || 'Medical Registration Certificate').trim().slice(0, 80),
      mimeType: String(doc.mimeType || '').trim().slice(0, 80),
      sizeBytes: Number(doc.sizeBytes) || 0,
      documentNumber: String(doc.documentNumber || '').trim().slice(0, 80),
      dataUrl: typeof doc.dataUrl === 'string' && doc.dataUrl.startsWith('data:') ? doc.dataUrl : '',
      uploadedAt: doc.uploadedAt || new Date().toISOString()
    }));
};

const submitRoleVerification = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    const body = req.body || {};
    const callerId = String(req.user._id || req.user.id);
    const targetUser = await MongoDb.users.findById(callerId);

    if (!targetUser) {
      return res.status(404).json({ success: false, error: 'User account not found' });
    }

    const userRoles = Array.isArray(targetUser.roles) && targetUser.roles.length > 0 ? targetUser.roles : [targetUser.role];
    if (!userRoles.includes('DOCTOR')) {
      return res.status(403).json({
        success: false,
        error: 'Only Doctor accounts can submit medical verification credentials.'
      });
    }

    const existingProf = targetUser.professionalDetails || {};
    const existingVerif = targetUser.doctorVerification || {};
    const existingDocProfile = await MongoDb.doctors.findOne({ userId: callerId }).catch(() => null);

    const nextName = String(body.name || targetUser.name || targetUser.fullName || '').trim();
    const nextPhone = String(body.phone || targetUser.phone || existingDocProfile?.phone || '').trim();
    const nextQuals = String(body.qualifications || body.qualification || existingProf.qualifications || existingDocProfile?.qualification || '').trim();
    const nextSpec = String(body.specialization || existingProf.specialization || existingDocProfile?.specialization || '').trim();
    const nextExp = Number(body.experienceYears ?? body.experience ?? existingProf.experienceYears ?? existingDocProfile?.experience ?? 0);
    const nextFee = Number(body.consultationFee ?? existingProf.consultationFee ?? existingDocProfile?.consultationFee ?? 500);
    const nextNmc = String(
      body.nmcRegistrationNumber ||
        body.medicalRegistrationNumber ||
        existingProf.nmcRegistrationNumber ||
        existingVerif.nmcRegistrationNumber ||
        existingDocProfile?.medicalRegistrationNumber ||
        ''
    ).trim();
    const nextCouncil = String(
      body.stateMedicalCouncil ||
        body.registrationAuthority ||
        existingProf.stateMedicalCouncil ||
        existingVerif.stateMedicalCouncil ||
        existingDocProfile?.registrationAuthority ||
        'State Medical Council'
    ).trim();
    const nextClinicName = String(body.clinicName || existingProf.clinicName || existingDocProfile?.clinicName || '').trim();
    const nextClinicAddress = String(body.clinicAddress || existingProf.clinicAddress || existingDocProfile?.clinicAddress || '').trim();
    const nextCity = String(body.city ?? existingProf.city ?? existingDocProfile?.city ?? '').trim();
    const nextState = String(body.state ?? existingProf.state ?? existingDocProfile?.state ?? '').trim();
    const nextPincode = String(body.pincode ?? existingProf.pincode ?? existingDocProfile?.pincode ?? '').trim();
    const nextCTypes = Array.isArray(body.consultationTypes) && body.consultationTypes.length > 0
      ? body.consultationTypes
      : Array.isArray(existingProf.consultationTypes) && existingProf.consultationTypes.length > 0
        ? existingProf.consultationTypes
        : ['In-Person', 'Video'];
    const nextLangs = Array.isArray(body.languages) && body.languages.length > 0
      ? body.languages
      : Array.isArray(existingProf.languages) && existingProf.languages.length > 0
        ? existingProf.languages
        : ['English'];
    const nextAbout = String(body.about ?? existingProf.about ?? existingDocProfile?.about ?? '').trim();

    if (!nextPhone || !nextQuals || !nextSpec || !nextNmc || (!nextClinicName && !nextClinicAddress)) {
      return res.status(400).json({
        success: false,
        error: 'Complete your Doctor Profile (phone, qualification, specialization, NMC registration number, and clinic name/address) before submitting for verification.'
      });
    }

    const scheduleCheck = validateAndNormalizeAvailabilitySchedule(
      body.availabilitySchedule || existingProf.availabilitySchedule || {},
      existingProf.availabilitySchedule || null,
      {
        slotDurationMinutes: body.slotDurationMinutes ?? body.availabilitySchedule?.slotDurationMinutes,
        blockedDates: body.blockedDates,
        blockedDateReasons: body.blockedDateReasons,
        existingBlockedDates: Array.isArray(existingProf.blockedDates) ? existingProf.blockedDates : []
      }
    );
    if (scheduleCheck.error) {
      return res.status(400).json({ success: false, error: scheduleCheck.error });
    }

    const derived = deriveLegacySummaryFields(scheduleCheck.schedule);
    const verificationDocs =
      body.verificationDocuments !== undefined
        ? sanitizeVerificationDocuments(body.verificationDocuments)
        : Array.isArray(existingVerif.verificationDocuments)
          ? existingVerif.verificationDocuments
          : Array.isArray(existingDocProfile?.verificationDocuments)
            ? existingDocProfile.verificationDocuments
            : [];

    if (nextName) {
      targetUser.name = nextName;
      targetUser.fullName = nextName;
    }
    targetUser.phone = nextPhone;
    targetUser.onboarded = true;
    targetUser.onboardingStep = 'SUBMITTED';

    targetUser.professionalDetails = {
      ...existingProf,
      specialization: nextSpec,
      qualifications: nextQuals,
      experienceYears: Number.isFinite(nextExp) ? nextExp : 0,
      consultationFee: Number.isFinite(nextFee) ? nextFee : 500,
      consultationTypes: nextCTypes,
      clinicName: nextClinicName,
      clinicAddress: nextClinicAddress,
      city: nextCity,
      state: nextState,
      pincode: nextPincode,
      languages: nextLangs,
      about: nextAbout,
      nmcRegistrationNumber: nextNmc,
      stateMedicalCouncil: nextCouncil,
      availableDays: derived.availableDays,
      availableSlots: derived.availableSlots,
      slotDurationMinutes: derived.slotDurationMinutes,
      availabilityText: derived.availabilityText,
      availabilitySchedule: scheduleCheck.schedule,
      blockedDates: scheduleCheck.blockedDates,
      submittedAt: new Date()
    };

    const nextVerifStatus = existingVerif.status === 'APPROVED' ? 'APPROVED' : 'PENDING';
    targetUser.doctorVerification = {
      ...existingVerif,
      status: nextVerifStatus,
      submittedForVerification: true,
      submittedAt: new Date(),
      nmcRegistrationNumber: nextNmc,
      stateMedicalCouncil: nextCouncil,
      verificationDocuments: verificationDocs
    };

    const userRoleList = Array.isArray(targetUser.roles) && targetUser.roles.length > 0 ? targetUser.roles : [targetUser.role];
    const isMultiRole = userRoleList.some((r) => r !== 'DOCTOR');
    if (nextVerifStatus !== 'APPROVED' && !isMultiRole) {
      targetUser.accountStatus = 'PENDING_VERIFICATION';
    }
    targetUser.roleStatuses = {
      ...(targetUser.roleStatuses && typeof targetUser.roleStatuses === 'object' ? targetUser.roleStatuses : {}),
      DOCTOR: nextVerifStatus
    };

    if (typeof targetUser.markModified === 'function') {
      targetUser.markModified('professionalDetails');
      targetUser.markModified('doctorVerification');
      targetUser.markModified('roleStatuses');
    }

    await targetUser.save();

    await MongoDb.doctors
      .findOneAndUpdate(
        { userId: callerId },
        {
          $set: {
            fullName: targetUser.name,
            phone: nextPhone,
            specialization: nextSpec,
            qualification: nextQuals,
            experience: Number.isFinite(nextExp) ? nextExp : 0,
            consultationFee: Number.isFinite(nextFee) ? nextFee : 500,
            consultationTypes: nextCTypes,
            clinicName: nextClinicName,
            clinicAddress: nextClinicAddress,
            city: nextCity,
            state: nextState,
            pincode: nextPincode,
            languages: nextLangs,
            about: nextAbout,
            medicalRegistrationNumber: nextNmc,
            registrationAuthority: nextCouncil,
            availableDays: derived.availableDays,
            availableSlots: derived.availableSlots,
            slotDurationMinutes: derived.slotDurationMinutes,
            availabilityText: derived.availabilityText,
            availabilitySchedule: scheduleCheck.schedule,
            blockedDates: scheduleCheck.blockedDates,
            onboarded: true,
            onboardingStep: 'SUBMITTED',
            submittedForVerificationAt: new Date(),
            verificationDocuments: verificationDocs,
            verificationStatus: nextVerifStatus
          },
          $setOnInsert: {
            userId: callerId,
            doctorId: targetUser.roleId || '',
            email: targetUser.email || ''
          }
        },
        { upsert: true }
      )
      .catch(() => {});

    await recordAuditLog({
      actorId: targetUser._id || targetUser.id,
      actorRole: targetUser.role,
      action: 'VERIFICATION_SUBMITTED',
      targetType: 'User',
      targetId: targetUser._id || targetUser.id,
      details: { accountStatus: targetUser.accountStatus, verificationStatus: nextVerifStatus },
      req
    });

    const safeUser = targetUser.toAuthJSON ? targetUser.toAuthJSON() : targetUser;
    return res.json({
      success: true,
      message:
        nextVerifStatus === 'APPROVED'
          ? 'Profile and verification details updated.'
          : 'Profile & availability schedule submitted for verification. Status is now Pending Verification.',
      roleId: targetUser.roleId,
      accountStatus: targetUser.accountStatus,
      verificationStatus: nextVerifStatus,
      doctorVerification: targetUser.doctorVerification || null,
      user: safeUser
    });
  } catch (error) {
    console.error('[Submit Verification Error]:', error);
    return res.status(500).json({ success: false, error: error.message || 'Error submitting verification credentials' });
  }
};

// @desc    Authenticate user & get JWT token (Unified Login with Brute-Force Protection)
// @route   POST /api/auth/login
// @access  Public
const loginUser = async (req, res) => {
  try {
    const validationResult = loginSchema.safeParse(req.body);
    if (!validationResult.success) {
      const issues = validationResult.error.issues || [];
      const firstError = issues[0]?.message || 'Invalid input data';
      return res.status(400).json({
        success: false,
        error: firstError,
        message: firstError,
        details: issues
      });
    }

    const { email, password } = validationResult.data;
    const cleanEmail = email.trim().toLowerCase();

    let user = await MongoDb.users.findOne({ email: cleanEmail });
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password credentials',
        message: 'Invalid email or password credentials'
      });
    }

    // Check suspended or inactive status
    if (user.accountStatus === 'SUSPENDED' || user.isActive === false) {
      await recordAuditLog({
        actorId: user._id || user.id,
        actorRole: user.role,
        action: 'SUSPENDED_LOGIN_BLOCKED',
        targetType: 'User',
        targetId: user._id || user.id,
        details: { email: cleanEmail },
        req
      });
      return res.status(403).json({
        success: false,
        error: 'Your account has been suspended by an administrator. Please contact support.',
        message: 'Your account has been suspended by an administrator.'
      });
    }

    // Administrators must authenticate via the dedicated Admin Portal (/api/admin/auth/login)
    if (String(user.role || '').toUpperCase() === 'ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'Administrators must sign in through the centralized Admin Portal (/admin/login).',
        code: 'ADMIN_PORTAL_REQUIRED'
      });
    }

    // Check brute-force lockout
    if (user.isLocked()) {
      const remainingMins = Math.ceil((new Date(user.lockUntil).getTime() - Date.now()) / (60 * 1000));
      return res.status(423).json({
        success: false,
        error: `Account is temporarily locked due to multiple failed login attempts. Please try again in ${remainingMins} minutes.`
      });
    }

    // Verify password using bcrypt
    const isMatch = await user.matchPassword(password);
    if (!isMatch) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= MAX_FAILED_LOGINS) {
        user.lockUntil = new Date(Date.now() + LOCK_TIME_MS);
        await user.save();
        await recordAuditLog({
          actorId: user._id || user.id,
          actorRole: user.role,
          action: `${user.role}_LOGIN_LOCKED`,
          targetType: 'User',
          targetId: user._id || user.id,
          details: { email: cleanEmail, reason: 'MAX_FAILED_ATTEMPTS' },
          req
        });
        return res.status(423).json({
          success: false,
          error: 'Account locked due to 5 consecutive failed login attempts. Please try again in 15 minutes.'
        });
      }
      await user.save();
      await recordAuditLog({
        actorId: user._id || user.id,
        actorRole: user.role,
        action: `${user.role}_LOGIN_FAILED`,
        targetType: 'User',
        targetId: user._id || user.id,
        details: { email: cleanEmail, attempts: user.failedLoginAttempts },
        req
      });
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password credentials',
        message: 'Invalid email or password credentials'
      });
    }

    // Password matches! Enforce Email OTP gates before granting session when OTP is active
    user.failedLoginAttempts = 0;
    user.lockUntil = null;

    if (isOtpEnabled() && (!user.emailVerified || user.accountStatus === 'PENDING_EMAIL_VERIFICATION')) {
      const otpDispatch = await issueAndSendEmailOtp({
        user,
        email: cleanEmail,
        purpose: 'signup_verification',
        req,
        enforceCooldown: true
      });

      if (!otpDispatch.success && otpDispatch.code !== 'OTP_COOLDOWN_ACTIVE') {
        return res.status(otpDispatch.status || 503).json({
          success: false,
          code: otpDispatch.code || 'EMAIL_DELIVERY_FAILED',
          error: otpDispatch.error || 'Unable to dispatch verification code email.'
        });
      }

      return res.status(403).json({
        success: false,
        code: 'EMAIL_VERIFICATION_REQUIRED',
        requireOtp: true,
        requireEmailConfirmation: true,
        otpPurpose: 'signup_verification',
        email: cleanEmail,
        maskedEmail: maskEmail(cleanEmail),
        expiresInSeconds: otpDispatch.expiresInSeconds || OTP_EXPIRATION_MINUTES * 60,
        cooldownSeconds: otpDispatch.retryAfterSeconds || otpDispatch.cooldownSeconds || OTP_RESEND_COOLDOWN_SECONDS,
        retryAfterSeconds: otpDispatch.retryAfterSeconds || 0,
        error:
          otpDispatch.code === 'OTP_COOLDOWN_ACTIVE'
            ? `Email verification required. Enter the code recently sent to ${maskEmail(cleanEmail)} or wait ${otpDispatch.retryAfterSeconds}s to resend.`
            : `Email verification required. We sent a 6-digit verification code to ${maskEmail(cleanEmail)}.`,
        message:
          otpDispatch.code === 'OTP_COOLDOWN_ACTIVE'
            ? `Email verification required. Enter the code recently sent to ${maskEmail(cleanEmail)} or wait ${otpDispatch.retryAfterSeconds}s to resend.`
            : `Email verification required. We sent a 6-digit verification code to ${maskEmail(cleanEmail)}.`
      });
    }

    if (isOtpEnabled() && user.twoFactorEnabled === true) {
      await user.save();
      const otpDispatch = await issueAndSendEmailOtp({
        user,
        email: cleanEmail,
        purpose: 'login_2fa',
        req,
        enforceCooldown: true
      });

      if (!otpDispatch.success && otpDispatch.code !== 'OTP_COOLDOWN_ACTIVE') {
        return res.status(otpDispatch.status || 503).json({
          success: false,
          code: otpDispatch.code || 'EMAIL_DELIVERY_FAILED',
          error: otpDispatch.error || 'Unable to dispatch two-factor verification code.'
        });
      }

      return res.status(202).json({
        success: false,
        code: 'TWO_FACTOR_REQUIRED',
        requireOtp: true,
        requireEmailConfirmation: true,
        otpPurpose: 'login_2fa',
        email: cleanEmail,
        maskedEmail: maskEmail(cleanEmail),
        expiresInSeconds: otpDispatch.expiresInSeconds || OTP_EXPIRATION_MINUTES * 60,
        cooldownSeconds: otpDispatch.retryAfterSeconds || otpDispatch.cooldownSeconds || OTP_RESEND_COOLDOWN_SECONDS,
        retryAfterSeconds: otpDispatch.retryAfterSeconds || 0,
        message:
          otpDispatch.code === 'OTP_COOLDOWN_ACTIVE'
            ? `Two-factor verification required. Enter the code sent to ${maskEmail(cleanEmail)} or wait ${otpDispatch.retryAfterSeconds}s to resend.`
            : `Two-factor verification code sent to ${maskEmail(cleanEmail)}. Valid for ${OTP_EXPIRATION_MINUTES} minutes.`
      });
    }

    if (!isOtpEnabled()) {
      user.emailVerified = true;
      user.verified = true;

      if (user.accountStatus === 'PENDING_EMAIL_VERIFICATION') {
        if (user.role === 'PATIENT') {
          user.accountStatus = 'ACTIVE';
        } else if (user.role === 'DOCTOR') {
          user.accountStatus = user.doctorVerification?.status === 'APPROVED' ? 'VERIFIED' : 'PENDING_VERIFICATION';
        } else if (user.role === 'AMBULANCE_PARTNER') {
          user.accountStatus = user.vehicleDetails?.vehicleNumber ? 'VERIFIED' : 'PENDING_DOCUMENT_REVIEW';
        } else if (user.role === 'PHARMACY') {
          user.accountStatus = user.licenseDetails?.drugLicenseNumber ? 'VERIFIED' : 'PENDING_DOCUMENT_REVIEW';
        } else {
          user.accountStatus = 'ACTIVE';
        }
      }
    }

    if (!user.roleId) {
      user.roleId = generateRoleId(user.role);
    }

    await user.save();

    // Record authenticated login session
    const sessionId = await recordLoginSession(user, req);

    await recordAuditLog({
      actorId: user._id || user.id,
      actorRole: user.role,
      action: `${user.role}_LOGIN`,
      targetType: 'User',
      targetId: user._id || user.id,
      details: { role: user.role },
      req
    });

    const token = generateToken(
      user._id || user.id,
      user.email,
      user.role,
      user.name,
      user.roleId,
      sessionId
    );

    res.cookie('token', token, getCookieOptions());

    return res.status(200).json({
      success: true,
      message: 'User logged in successfully',
      token,
      sessionId,
      user: user.toAuthJSON ? user.toAuthJSON() : user
    });
  } catch (error) {
    console.error('[Backend Auth Login Error]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Internal server authentication error'
    });
  }
};

// @desc    Logout user & clear cookie (and revoke current session if present)
// @route   POST /api/auth/logout
// @access  Public / Private
const logoutUser = async (req, res) => {
  try {
    const sessionId = req.currentSessionId || req.body?.sessionId;
    if (sessionId && (isDatabaseConnected() || (MongoDb && MongoDb.isAvailable()))) {
      await MongoDb.sessions.updateOne(
        { sessionId },
        { $set: { isRevoked: true, revokedAt: new Date() } }
      ).catch(() => {});
    }
    if (req.user) {
      await recordAuditLog({
        actorId: req.user._id || req.user.id,
        actorRole: req.user.role,
        action: `${req.user.role}_LOGOUT`,
        targetType: 'Session',
        targetId: sessionId || '',
        req
      });
    }
  } catch (_) {}

  res.clearCookie('token', {
    httpOnly: true,
    secure: config.server.isProduction,
    sameSite: config.server.isProduction ? 'none' : 'lax'
  });
  return res.status(200).json({
    success: true,
    message: 'User logged out successfully'
  });
};

// @desc    Get active login sessions for authenticated user
// @route   GET /api/auth/sessions
// @access  Private (Authenticated User)
const getUserSessions = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized, please login first'
      });
    }

    if (!isDatabaseConnected() && (!MongoDb || !MongoDb.isAvailable())) {
      return res.status(200).json({
        success: true,
        count: 0,
        sessions: []
      });
    }

    const activeSessions = await MongoDb.sessions.find(
      { userId: String(userId), isRevoked: false },
      { lastActive: -1 }
    );

    const currentSessionId = req.currentSessionId || null;

    const formattedSessions = activeSessions.map((s) => ({
      id: s.sessionId,
      device: s.device || 'Unknown Device',
      location: s.location || 'Location Unavailable',
      ip: s.ip || 'Unknown IP',
      lastActive: formatLastActive(s.lastActive),
      lastActiveAt: s.lastActive,
      createdAt: s.createdAt,
      isCurrent: Boolean(currentSessionId && s.sessionId === currentSessionId)
    }));

    return res.status(200).json({
      success: true,
      count: formattedSessions.length,
      sessions: formattedSessions
    });
  } catch (error) {
    console.error('[Get User Sessions Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to retrieve active login sessions'
    });
  }
};

// @desc    Revoke specific login session
// @route   POST /api/auth/sessions/:sessionId/revoke, DELETE /api/auth/sessions/:sessionId
// @access  Private (Authenticated User)
const revokeSession = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    const { sessionId } = req.params;

    if (!sessionId) {
      return res.status(400).json({
        success: false,
        message: 'Session ID is required'
      });
    }

    if (!isDatabaseConnected() && (!MongoDb || !MongoDb.isAvailable())) {
      return res.status(503).json({
        success: false,
        message: 'Database service is currently unavailable'
      });
    }

    const session = await MongoDb.sessions.findOne({ sessionId: String(sessionId).trim() });

    if (!session || String(session.userId) !== String(userId)) {
      return res.status(404).json({
        success: false,
        message: 'Session not found or does not belong to your account'
      });
    }

    session.isRevoked = true;
    session.revokedAt = new Date();
    await session.save();

    if (req.currentSessionId && req.currentSessionId === session.sessionId) {
      res.clearCookie('token', {
        httpOnly: true,
        secure: config.server.isProduction,
        sameSite: config.server.isProduction ? 'none' : 'lax'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Device session revoked successfully',
      revokedSessionId: session.sessionId
    });
  } catch (error) {
    console.error('[Revoke Session Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to revoke session'
    });
  }
};

// @desc    Revoke all other active login sessions (Logout all other devices)
// @route   POST /api/auth/sessions/revoke-others
// @access  Private (Authenticated User)
const revokeAllOtherSessions = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    const currentSessionId = req.currentSessionId || null;

    if (!isDatabaseConnected() && (!MongoDb || !MongoDb.isAvailable())) {
      return res.status(503).json({
        success: false,
        message: 'Database service is currently unavailable'
      });
    }

    const query = {
      userId: String(userId),
      isRevoked: false
    };
    if (currentSessionId) {
      query.sessionId = { $ne: currentSessionId };
    }

    const result = await MongoDb.sessions.updateMany(query, {
      $set: {
        isRevoked: true,
        revokedAt: new Date()
      }
    });

    return res.status(200).json({
      success: true,
      message: 'Logged out of all other remote device sessions',
      revokedCount: result.modifiedCount || 0
    });
  } catch (error) {
    console.error('[Revoke Other Sessions Error]:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to revoke other sessions'
    });
  }
};

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Not authenticated'
      });
    }

    const userData = req.user.toAuthJSON ? req.user.toAuthJSON() : {
      id: req.user.id || req.user._id,
      roleId: req.user.roleId,
      name: req.user.name,
      age: req.user.age,
      dob: req.user.dob || '',
      gender: req.user.gender || '',
      phone: req.user.phone || '',
      address: req.user.address || '',
      email: req.user.email,
      role: req.user.role,
      emailVerified: req.user.emailVerified,
      verified: req.user.verified,
      accountStatus: req.user.accountStatus,
      doctorVerification: req.user.doctorVerification || null,
      notificationPreferences: req.user.notificationPreferences || { inApp: true, email: true, appointmentReminders: true },
      privacySettings: req.user.privacySettings || { shareHealthSummaryOnBooking: false, allowEmergencyLookup: true, consentLogsEnabled: true },
      professionalDetails: req.user.professionalDetails || null,
      avatarUrl: req.user.avatarUrl || req.user.professionalDetails?.avatarUrl || req.user.usage?.avatarUrl || '',
      createdAt: req.user.createdAt || req.user.created_at,
      updatedAt: req.user.updatedAt || req.user.updated_at
    };

    return res.json({
      success: true,
      user: userData
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: error.message || 'Error fetching user profile'
    });
  }
};

// @desc    Update user profile & account preferences
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = async (req, res) => {
  try {
    // Prevent arbitrary privilege/role/identity tampering via profile update requests
    if (req.body?.role !== undefined && String(req.body.role).toUpperCase() !== String(req.user.role || '').toUpperCase()) {
      return res.status(403).json({
        success: false,
        error: 'Account role cannot be modified via profile updates.'
      });
    }
    if (req.body?.roles !== undefined || req.body?.roleStatuses !== undefined || req.body?.userId !== undefined) {
      return res.status(403).json({
        success: false,
        error: 'Assigned roles and identity IDs cannot be modified via profile updates.'
      });
    }
    if (req.body?.accountStatus !== undefined) {
      return res.status(403).json({
        success: false,
        error: 'Account status cannot be modified via profile updates.'
      });
    }

    const validationResult = updateProfileSchema.safeParse(req.body);
    if (!validationResult.success) {
      const issues = validationResult.error.issues || [];
      const firstError = issues[0]?.message || 'Invalid profile update data';
      return res.status(400).json({
        success: false,
        error: firstError,
        message: firstError,
        details: issues
      });
    }

    const {
      name,
      age,
      email,
      phone,
      dob,
      gender,
      address,
      bloodGroup,
      allergies,
      conditions,
      emergencyContact,
      twoFactorEnabled,
      notificationPreferences,
      privacySettings
    } = validationResult.data;

    const user = await MongoDb.users.findById(req.user._id || req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    let emailChanged = false;
    let normalizedNewEmail = '';
    if (email) {
      normalizedNewEmail = email.toLowerCase().trim();
      const existingEmail = String(user.normalizedEmail || user.email || '').toLowerCase().trim();
      if (normalizedNewEmail !== existingEmail) {
        const collision = await MongoDb.users.findOne({ email: normalizedNewEmail });
        if (collision && String(collision._id || collision.id) !== String(user._id || user.id)) {
          return res.status(409).json({
            success: false,
            code: 'EMAIL_ALREADY_REGISTERED',
            error: 'This email is already registered with Jivexa Health. Please log in using your existing account.'
          });
        }
        emailChanged = true;
        user.email = normalizedNewEmail;
        user.normalizedEmail = normalizedNewEmail;
        // Require re-verification when account email changes
        user.emailVerified = false;
        user.verified = false;
      }
    }

    if (name) {
      user.name = name;
      user.fullName = name;
    }
    if (age !== undefined) user.age = age;
    if (phone !== undefined) user.phone = phone;
    if (dob !== undefined) user.dob = dob;
    if (gender !== undefined) user.gender = gender;
    if (address !== undefined) user.address = address;
    if (typeof twoFactorEnabled === 'boolean') user.twoFactorEnabled = twoFactorEnabled;

    if (notificationPreferences) {
      user.notificationPreferences = {
        ...(user.notificationPreferences || { inApp: true, email: true, appointmentReminders: true }),
        ...notificationPreferences
      };
    }

    if (privacySettings) {
      user.privacySettings = {
        ...(user.privacySettings || { shareHealthSummaryOnBooking: false, allowEmergencyLookup: true, consentLogsEnabled: true }),
        ...privacySettings
      };
    }

    await user.save();

    const activeUserRoles = getUserRoles(user);
    // Sync patient profile collection & HealthId record if account holds PATIENT role
    if (activeUserRoles.includes('PATIENT')) {
      const patientSet = {
        ...(name ? { fullName: name } : {}),
        ...(emailChanged ? { email: normalizedNewEmail } : {}),
        ...(phone !== undefined ? { phone } : {}),
        ...(dob !== undefined ? { dateOfBirth: dob } : {}),
        ...(gender !== undefined ? { gender } : {}),
        ...(address !== undefined ? { address } : {}),
        ...(bloodGroup ? { bloodGroup } : {}),
        ...(allergies !== undefined
          ? { allergies: String(allergies).split(',').map((s) => s.trim()).filter(Boolean) }
          : {}),
        ...(emergencyContact && typeof emergencyContact === 'object' ? { emergencyContacts: [emergencyContact] } : {}),
        ...(age !== undefined ? { 'medicalProfile.age': age } : {})
      };
      if (Object.keys(patientSet).length > 0) {
        await MongoDb.patients
          .findOneAndUpdate(
            { userId: String(user._id || user.id) },
            {
              $set: patientSet,
              $setOnInsert: {
                userId: String(user._id || user.id),
                patientId: user.roleId || '',
                healthId: user.healthId || ''
              }
            },
            { upsert: true }
          )
          .catch(() => {});
      }

      const healthIdRecord = await MongoDb.healthIds.findOne({ userId: String(user._id || user.id) });
      if (healthIdRecord) {
        if (name) healthIdRecord.fullName = name;
        if (emailChanged) healthIdRecord.email = normalizedNewEmail;
        if (phone !== undefined) healthIdRecord.phoneNumber = phone;
        if (dob) healthIdRecord.dateOfBirth = dob;
        if (gender && ['Male', 'Female', 'Other', 'Unspecified'].includes(gender)) {
          healthIdRecord.gender = gender;
        }
        if (address !== undefined) healthIdRecord.address = address;
        if (bloodGroup) healthIdRecord.bloodGroup = bloodGroup;
        if (emergencyContact && typeof emergencyContact === 'object') {
          healthIdRecord.emergencyContact = {
            ...(healthIdRecord.emergencyContact || {}),
            ...emergencyContact
          };
        }
        if (allergies !== undefined || conditions !== undefined) {
          healthIdRecord.healthProfile = {
            ...(healthIdRecord.healthProfile || {}),
            ...(allergies !== undefined ? { allergies: String(allergies).split(',').map((s) => s.trim()).filter(Boolean) } : {}),
            ...(conditions !== undefined ? { chronicConditions: String(conditions).split(',').map((s) => s.trim()).filter(Boolean) } : {})
          };
        }
        if (typeof healthIdRecord.save === 'function') {
          await healthIdRecord.save().catch(() => {});
        }
      }
    }

    if (activeUserRoles.includes('DOCTOR') && (name || emailChanged || phone !== undefined)) {
      await MongoDb.doctors
        .findOneAndUpdate(
          { userId: String(user._id || user.id) },
          {
            $set: {
              ...(name ? { fullName: name } : {}),
              ...(emailChanged ? { email: normalizedNewEmail } : {}),
              ...(phone !== undefined ? { phone } : {})
            }
          }
        )
        .catch(() => {});
    }

    await recordAuditLog({
      actorId: user._id || user.id,
      actorRole: user.role,
      action: 'PROFILE_UPDATED',
      targetType: 'User',
      targetId: user._id || user.id,
      details: { updatedFields: Object.keys(validationResult.data) },
      req
    });

    return res.json({
      success: true,
      message: 'Profile updated successfully',
      user: user.toAuthJSON()
    });
  } catch (error) {
    console.error('[Update Profile Error]:', error);
    return res.status(500).json({ success: false, error: error.message || 'Server error updating profile' });
  }
};

// @desc    Change authenticated user's password
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = async (req, res) => {
  try {
    const validationResult = changePasswordSchema.safeParse(req.body);
    if (!validationResult.success) {
      const issues = validationResult.error.issues || [];
      const firstError = issues[0]?.message || 'Invalid password payload';
      return res.status(400).json({
        success: false,
        error: firstError,
        message: firstError,
        details: issues
      });
    }

    const { currentPassword, newPassword } = validationResult.data;
    const userId = req.user._id || req.user.id;
    const user = await MongoDb.users.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const isMatch = await user.matchPassword(currentPassword);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Current password is incorrect'
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        error: 'New password must be different from your current password'
      });
    }

    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();

    // Revoke other active sessions upon password change so stale tokens cannot persist
    if (MongoDb && MongoDb.sessions) {
      const filter = req.currentSessionId
        ? { userId: String(userId), sessionId: { $ne: req.currentSessionId }, isRevoked: false }
        : { userId: String(userId), isRevoked: false };
      await MongoDb.sessions.updateMany(filter, { $set: { isRevoked: true, revokedAt: new Date() } }).catch(() => {});
    }

    await recordAuditLog({
      actorId: userId,
      actorRole: user.role,
      action: 'PASSWORD_CHANGED',
      targetType: 'User',
      targetId: userId,
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully'
    });
  } catch (error) {
    console.error('[Change Password Error]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Failed to update password'
    });
  }
};

// @desc    Get audit logs for current user
// @route   GET /api/auth/audit-logs
// @access  Private
const getMyAuditLogs = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const logs = await MongoDb.auditLogs.find({
      $or: [{ actorId: userId }, { targetId: userId }]
    });
    return res.status(200).json({
      success: true,
      count: logs.length,
      logs
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve audit logs'
    });
  }
};

// @desc    Upload / Update profile photo (Stored as Data URL in MongoDB)
// @route   POST /api/auth/profile-photo
// @access  Private
const uploadProfilePhoto = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const { image, mimeType } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'Image data is required' });
    }

    let base64Data = image;
    let detectedMime = mimeType || 'image/jpeg';
    if (typeof image === 'string' && image.startsWith('data:')) {
      const match = image.match(/^data:([a-zA-Z0-9\/+-]+);base64,(.+)$/);
      if (match) {
        detectedMime = match[1];
        base64Data = match[2];
      }
    }

    const allowedMimeTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/jpg'];
    if (!detectedMime || !allowedMimeTypes.includes(detectedMime.toLowerCase())) {
      return res.status(400).json({
        success: false,
        error: 'Invalid image format. Allowed formats: JPG, JPEG, PNG, WEBP.'
      });
    }

    const buffer = Buffer.from(base64Data, 'base64');
    const maxSize = 5 * 1024 * 1024; // 5 MB
    if (buffer.length > maxSize) {
      return res.status(400).json({
        success: false,
        error: 'Image size exceeds maximum limit of 5MB.'
      });
    }

    const fullDataUrl = `data:${detectedMime};base64,${base64Data}`;

    // Persist in MongoDB User
    const user = await MongoDb.users.findById(userId);
    if (user) {
      user.avatarUrl = fullDataUrl;
      if (user.professionalDetails) user.professionalDetails.avatarUrl = fullDataUrl;
      if (user.usage) user.usage.avatarUrl = fullDataUrl;
      await user.save();
    }

    // Sync in linked HealthId
    const healthIdRecord = await MongoDb.healthIds.findOne({ userId });
    if (healthIdRecord) {
      healthIdRecord.healthProfile = {
        ...(healthIdRecord.healthProfile || {}),
        avatarUrl: fullDataUrl
      };
      await healthIdRecord.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Profile photo uploaded successfully',
      avatarUrl: fullDataUrl
    });
  } catch (error) {
    console.error('[Upload Profile Photo Error]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Server error processing profile photo'
    });
  }
};

// @desc    Remove profile photo
// @route   DELETE /api/auth/profile-photo
// @access  Private
const removeProfilePhoto = async (req, res) => {
  try {
    const userId = req.user?._id || req.user?.id;
    if (!userId) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }

    const user = await MongoDb.users.findById(userId);
    if (user) {
      user.avatarUrl = '';
      if (user.professionalDetails) user.professionalDetails.avatarUrl = '';
      if (user.usage) user.usage.avatarUrl = '';
      await user.save();
    }

    const healthIdRecord = await MongoDb.healthIds.findOne({ userId });
    if (healthIdRecord && healthIdRecord.healthProfile) {
      healthIdRecord.healthProfile.avatarUrl = '';
      await healthIdRecord.save();
    }

    return res.status(200).json({
      success: true,
      message: 'Profile photo removed successfully'
    });
  } catch (error) {
    console.error('[Remove Profile Photo Error]:', error);
    return res.status(500).json({
      success: false,
      error: error.message || 'Server error removing profile photo'
    });
  }
};

// @desc    Apply for an additional role ('PATIENT' or 'DOCTOR') on the SAME authenticated User account
// @route   POST /api/auth/roles/apply
// @access  Private
const applyForRole = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    const targetRole = String(req.body?.targetRole || req.body?.role || '').trim().toUpperCase();
    if (targetRole === 'ADMIN' || targetRole === 'SUPER_ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'Administrator roles cannot be requested through user self-service.'
      });
    }
    if (targetRole === 'AMBULANCE_PARTNER' || targetRole === 'AMBULANCE_OPERATOR' || targetRole === 'PHARMACY' || targetRole === 'PHARMACY_OWNER') {
      return res.status(403).json({
        success: false,
        error: 'Ambulance and Pharmacy partner onboarding is scheduled for a future phase.'
      });
    }
    if (targetRole !== 'PATIENT' && targetRole !== 'DOCTOR') {
      return res.status(400).json({
        success: false,
        error: 'Only PATIENT or DOCTOR role applications are supported.'
      });
    }

    const user = await MongoDb.users.findById(req.user._id || req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User account not found' });
    }
    if (String(user.role || '').toUpperCase() === 'ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'Administrator accounts cannot apply for Patient or Doctor marketplace roles.'
      });
    }

    const existingRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [String(user.role || 'PATIENT').toUpperCase()];
    const existingStatus = user.roleStatuses?.[targetRole];
    if (existingRoles.includes(targetRole) && String(existingStatus || '').toUpperCase() !== 'REVOKED') {
      return res.status(409).json({
        success: false,
        error: `This account already holds the ${targetRole} role.`
      });
    }

    const cleanEmail = String(user.normalizedEmail || user.email || '').trim().toLowerCase();
    const roleSpecificId = generateRoleId(targetRole);
    let patientPayload = null;
    let healthIdPayload = null;
    let doctorPayload = null;

    if (targetRole === 'DOCTOR') {
      const docBuilt = buildDoctorRegistrationPayloads(req.body || {}, {
        name: user.fullName || user.name,
        cleanEmail,
        roleId: roleSpecificId,
        fallbackPhone: user.phone || ''
      });
      if (docBuilt.error) {
        return res.status(400).json({ success: false, error: docBuilt.error });
      }
      user.professionalDetails = docBuilt.professionalDetails;
      user.doctorVerification = docBuilt.doctorVerification;
      if (!user.phone && docBuilt.phoneVal) user.phone = docBuilt.phoneVal;
      doctorPayload = docBuilt.doctorPayload;
    } else if (targetRole === 'PATIENT') {
      const generatedHealthId = user.healthId || generateCanonicalHealthId();
      user.healthId = generatedHealthId;
      const patBuilt = buildPatientRegistrationPayloads(req.body || {}, {
        name: user.fullName || user.name,
        cleanEmail,
        roleId: roleSpecificId,
        generatedHealthId,
        age: user.age,
        fallbackPhone: user.phone || ''
      });
      patientPayload = patBuilt.patientPayload;
      healthIdPayload = patBuilt.healthIdPayload;
    }

    const { user: updatedUser, patientProfile, doctorProfile } = await applyAdditionalRoleWithProfile({
      user,
      targetRole,
      patientPayload,
      doctorPayload,
      healthIdPayload
    });

    await recordAuditLog({
      actorId: updatedUser._id || updatedUser.id,
      actorRole: updatedUser.role,
      action: `${targetRole}_ROLE_APPLIED`,
      targetType: 'User',
      targetId: updatedUser._id || updatedUser.id,
      details: {
        userId: updatedUser.userId,
        appliedRole: targetRole,
        status: targetRole === 'DOCTOR' ? 'PENDING' : 'ACTIVE'
      },
      req
    });

    const safeUser = updatedUser.toAuthJSON ? updatedUser.toAuthJSON() : updatedUser;
    return res.status(200).json({
      success: true,
      message: targetRole === 'DOCTOR'
        ? 'Doctor role application submitted under your existing account. Verification is PENDING admin review.'
        : 'Patient role activated on your existing account.',
      user: safeUser,
      ...(patientProfile ? { patientProfile } : {}),
      ...(doctorProfile ? { doctorProfile } : {})
    });
  } catch (error) {
    console.error('[Apply For Role Error]:', error);
    return res.status(500).json({ success: false, error: error.message || 'Failed to apply for additional role' });
  }
};

// @desc    Switch active dashboard role across already-assigned roles ('PATIENT' <-> 'DOCTOR')
// @route   POST /api/auth/roles/switch
// @access  Private
const switchActiveRole = async (req, res) => {
  try {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Authentication required' });
    }
    const targetRole = String(req.body?.targetRole || req.body?.role || '').trim().toUpperCase();
    if (targetRole !== 'PATIENT' && targetRole !== 'DOCTOR') {
      return res.status(403).json({
        success: false,
        error: 'Role switching is restricted to PATIENT and DOCTOR workspace contexts.'
      });
    }

    const user = await MongoDb.users.findById(req.user._id || req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const activeRoles = getUserRoles(user);
    if (!activeRoles.includes(targetRole)) {
      return res.status(403).json({
        success: false,
        error: `Your account does not currently hold the ${targetRole} role.`
      });
    }

    user.role = targetRole;
    await user.save();

    const token = generateToken(
      user._id || user.id,
      user.email,
      targetRole,
      user.name,
      user.roleId,
      req.currentSessionId || null
    );
    res.cookie('token', token, getCookieOptions());

    await recordAuditLog({
      actorId: user._id || user.id,
      actorRole: targetRole,
      action: 'ACTIVE_ROLE_SWITCHED',
      targetType: 'User',
      targetId: user._id || user.id,
      details: { switchedTo: targetRole, userId: user.userId },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Switched active workspace to ${targetRole}`,
      token,
      user: user.toAuthJSON ? user.toAuthJSON() : user
    });
  } catch (error) {
    console.error('[Switch Active Role Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to switch active role' });
  }
};

// @desc    Initiate password reset (anti-enumeration safe)
// @route   POST /api/auth/forgot-password
// @access  Public
const forgotPassword = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    if (!cleanEmail) {
      return res.status(400).json({ success: false, error: 'Email address is required' });
    }

    const user = await MongoDb.users.findOne({ email: cleanEmail });
    if (user && user.role !== 'ADMIN' && user.accountStatus !== 'SUSPENDED') {
      const rawToken = crypto.randomBytes(24).toString('hex');
      const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
      user.resetPasswordTokenHash = tokenHash;
      user.resetPasswordExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
      await user.save();

      await sendPasswordResetEmail({ email: cleanEmail, name: user.name, resetToken: rawToken }).catch(() => {});
      await recordAuditLog({
        actorId: user._id || user.id,
        actorRole: user.role,
        action: 'PASSWORD_RESET_REQUESTED',
        targetType: 'User',
        targetId: user._id || user.id,
        req
      });
    }

    return res.status(200).json({
      success: true,
      message: 'If an account matches that email address, password reset instructions have been dispatched.'
    });
  } catch (error) {
    console.error('[Forgot Password Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to initiate password reset' });
  }
};

// @desc    Complete password reset using valid reset token and revoke active sessions
// @route   POST /api/auth/reset-password
// @access  Public
const resetPasswordWithToken = async (req, res) => {
  try {
    const cleanEmail = String(req.body?.email || '').trim().toLowerCase();
    const resetToken = String(req.body?.resetToken || req.body?.token || '').trim();
    const newPassword = String(req.body?.newPassword || '');

    if (!cleanEmail || !resetToken || newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'Valid email, reset token, and a new password (minimum 8 characters) are required.'
      });
    }

    const user = await MongoDb.users.findOne({ email: cleanEmail });
    if (!user || !user.resetPasswordTokenHash || !user.resetPasswordExpiresAt) {
      return res.status(400).json({ success: false, error: 'Invalid or expired password reset request.' });
    }
    if (new Date(user.resetPasswordExpiresAt).getTime() <= Date.now()) {
      return res.status(400).json({ success: false, error: 'Password reset token has expired.' });
    }

    const incomingHash = crypto.createHash('sha256').update(resetToken).digest('hex');
    if (incomingHash !== user.resetPasswordTokenHash) {
      return res.status(400).json({ success: false, error: 'Invalid or expired password reset token.' });
    }

    const salt = await bcrypt.genSalt(12);
    user.password = await bcrypt.hash(newPassword, salt);
    user.resetPasswordTokenHash = null;
    user.resetPasswordExpiresAt = null;
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    await user.save();

    if (MongoDb && MongoDb.sessions) {
      await MongoDb.sessions.updateMany(
        { userId: String(user._id || user.id), isRevoked: false },
        { $set: { isRevoked: true, revokedAt: new Date() } }
      ).catch(() => {});
    }

    await recordAuditLog({
      actorId: user._id || user.id,
      actorRole: user.role,
      action: 'PASSWORD_RESET_COMPLETED',
      targetType: 'User',
      targetId: user._id || user.id,
      req
    });

    return res.status(200).json({
      success: true,
      message: 'Password has been reset securely. Please log in with your new password.'
    });
  } catch (error) {
    console.error('[Reset Password Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to reset password' });
  }
};

module.exports = {
  registerUser,
  registerPatient,
  registerDoctor,
  loginUser,
  logoutUser,
  getMe,
  updateProfile,
  changePassword,
  getMyAuditLogs,
  sendOTP,
  verifyOTP,
  submitRoleVerification,
  applyForRole,
  switchActiveRole,
  forgotPassword,
  resetPasswordWithToken,
  uploadProfilePhoto,
  removeProfilePhoto,
  getUserSessions,
  revokeSession,
  revokeAllOtherSessions
};
