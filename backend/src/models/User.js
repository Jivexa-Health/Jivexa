const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const verificationHistorySchema = new mongoose.Schema(
  {
    status: { type: String, required: true },
    notes: { type: String, default: '' },
    reviewedBy: { type: String, default: '' },
    reviewedByName: { type: String, default: '' },
    reviewedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const doctorVerificationSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'INFO_REQUESTED'],
      default: 'PENDING'
    },
    submittedForVerification: { type: Boolean, default: false },
    submittedAt: { type: Date, default: null },
    nmcRegistrationNumber: { type: String, trim: true, default: '' },
    stateMedicalCouncil: { type: String, trim: true, default: '' },
    verificationDocuments: {
      type: [mongoose.Schema.Types.Mixed],
      default: undefined
    },
    verifiedAt: { type: Date, default: null },
    verifiedBy: { type: String, default: '' },
    verifiedByName: { type: String, default: '' },
    rejectionReason: { type: String, default: '' },
    requestedInfoReason: { type: String, default: '' },
    infoRequestedAt: { type: Date, default: null },
    verificationHistory: {
      type: [verificationHistorySchema],
      default: undefined
    }
  },
  { _id: false }
);

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number], // [longitude, latitude] in GeoJSON format
      default: undefined
    }
  },
  { _id: false }
);

const professionalDetailsSchema = new mongoose.Schema(
  {
    qualifications: { type: String, trim: true, default: '' },
    specialization: { type: String, trim: true, default: '' },
    nmcRegistrationNumber: { type: String, trim: true, default: '' },
    stateMedicalCouncil: { type: String, trim: true, default: '' },
    experienceYears: { type: Number, default: 0 },
    clinicName: { type: String, trim: true, default: '' },
    clinicAddress: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    pincode: { type: String, trim: true, default: '' },
    location: {
      type: geoPointSchema,
      default: undefined
    },
    consultationFee: { type: Number, default: 500 },
    consultationTypes: { type: [String], default: undefined },
    availableDays: { type: [String], default: undefined },
    availableSlots: { type: [String], default: undefined },
    availabilityText: { type: String, trim: true, default: '' },
    slotDurationMinutes: { type: Number, default: 15 },
    availabilitySchedule: { type: mongoose.Schema.Types.Mixed, default: undefined },
    blockedDates: { type: [String], default: undefined },
    about: { type: String, trim: true, default: '' },
    languages: { type: [String], default: undefined },
    avatarUrl: { type: String, default: '' }
  },
  { _id: false, strict: false }
);

const crypto = require('crypto');

const generateCanonicalUserId = () => `JIV-USER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

const userSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => new mongoose.Types.ObjectId().toString()
    },
    userId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
      index: true,
      default: generateCanonicalUserId
    },
    roleId: {
      type: String,
      trim: true,
      index: true
    },
    name: {
      type: String,
      required: [true, 'User name is required'],
      trim: true
    },
    fullName: {
      type: String,
      trim: true,
      default: ''
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      index: true
    },
    normalizedEmail: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
      index: true
    },
    password: {
      type: String,
      required: [true, 'Password is required']
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true
    },
    role: {
      type: String,
      enum: ['PATIENT', 'DOCTOR', 'PHARMACY', 'ADMIN', 'SUPER_ADMIN', 'AMBULANCE_PARTNER'],
      default: 'PATIENT',
      index: true
    },
    roles: {
      type: [String],
      enum: ['PATIENT', 'DOCTOR', 'PHARMACY', 'ADMIN', 'SUPER_ADMIN', 'AMBULANCE_PARTNER'],
      default: undefined,
      index: true
    },
    roleStatuses: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined
    },
    healthId: {
      type: String,
      trim: true,
      default: undefined,
      index: true
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    age: {
      type: Number,
      default: null
    },
    dob: {
      type: String,
      trim: true,
      default: ''
    },
    gender: {
      type: String,
      trim: true,
      default: ''
    },
    address: {
      type: String,
      trim: true,
      default: ''
    },
    emailVerified: {
      type: Boolean,
      default: true
    },
    verified: {
      type: Boolean,
      default: true
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false
    },
    accountStatus: {
      type: String,
      default: 'ACTIVE'
    },
    onboarded: {
      type: Boolean,
      default: true
    },
    onboardingStep: {
      type: String,
      enum: ['PROFILE', 'AVAILABILITY', 'SUBMITTED', 'COMPLETED'],
      default: undefined
    },
    adminRole: {
      type: String,
      enum: ['SUPER_ADMIN', 'VERIFICATION_ADMIN', 'SUPPORT_ADMIN', 'OPERATIONS_ADMIN', 'TECHNICAL_ADMIN'],
      default: undefined
    },
    adminPermissions: {
      type: [String],
      default: undefined
    },
    doctorVerification: {
      type: doctorVerificationSchema,
      default: undefined
    },
    notificationPreferences: {
      inApp: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      appointmentReminders: { type: Boolean, default: true }
    },
    privacySettings: {
      shareHealthSummaryOnBooking: { type: Boolean, default: false },
      allowEmergencyLookup: { type: Boolean, default: true },
      consentLogsEnabled: { type: Boolean, default: true }
    },
    otpDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    resetPasswordTokenHash: {
      type: String,
      default: null
    },
    resetPasswordExpiresAt: {
      type: Date,
      default: null
    },
    failedLoginAttempts: {
      type: Number,
      default: 0
    },
    lockUntil: {
      type: Date,
      default: null
    },
    professionalDetails: {
      type: professionalDetailsSchema,
      default: undefined
    },
    vehicleDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    licenseDetails: {
      type: mongoose.Schema.Types.Mixed,
      default: null
    },
    usage: {
      tokenUsed: { type: Number, default: 0 },
      tokenLimit: { type: Number, default: 10000 },
      totalTokenUsed: { type: Number, default: 0 },
      resetAt: { type: Date, default: null },
      avatarUrl: { type: String, default: '' },
      avatarPath: { type: String, default: '' }
    },
    avatarUrl: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

// Virtual id field matching _id
userSchema.virtual('id').get(function () {
  return this._id;
});

userSchema.virtual('passwordHash').get(function () {
  return this.password;
});

// GeoJSON 2dsphere geospatial index for location-aware Doctor discovery (sparse so non-doctor users are unaffected)
userSchema.index({ 'professionalDetails.location': '2dsphere' }, { sparse: true });

// Pre-save hook to hash password with bcrypt (12 rounds) if modified
userSchema.pre('save', async function () {
  // Normalize email and keep normalizedEmail strictly in sync
  if (this.email) {
    this.email = String(this.email).trim().toLowerCase();
    this.normalizedEmail = this.email;
  }
  if (!this.userId) {
    this.userId = generateCanonicalUserId();
  }

  // Keep roles[] and active scalar role synchronized cleanly
  const primaryRole = String(this.role || 'PATIENT').toUpperCase();
  const baseRoles = Array.isArray(this.roles) && this.roles.length > 0 ? [...this.roles] : [primaryRole];
  if (!baseRoles.includes(primaryRole)) {
    baseRoles.push(primaryRole);
  }
  this.roles = [...new Set(baseRoles.map((r) => String(r).toUpperCase()))];
  if (!this.roleStatuses || typeof this.roleStatuses !== 'object') {
    this.roleStatuses = {
      [primaryRole]:
        primaryRole === 'DOCTOR'
          ? (this.doctorVerification?.status || 'PENDING')
          : 'ACTIVE'
    };
  }

  // Synchronize fullName <-> name and isActive <-> accountStatus
  if (this.name && !this.fullName) {
    this.fullName = this.name;
  } else if (this.fullName && !this.name) {
    this.name = this.fullName;
  }
  if (this.accountStatus === 'SUSPENDED') {
    this.isActive = false;
  } else if (this.isActive === undefined || this.isActive === null) {
    this.isActive = true;
  }

  // Strip incomplete GeoJSON location subdocument to prevent MongoDB 2dsphere index errors (code 16755)
  if (this.professionalDetails && this.professionalDetails.location) {
    const coords = this.professionalDetails.location.coordinates;
    const validCoords =
      Array.isArray(coords) &&
      coords.length === 2 &&
      Number.isFinite(Number(coords[0])) &&
      Number.isFinite(Number(coords[1]));
    if (!validCoords) {
      this.professionalDetails.location = undefined;
    }
  }

  // Hash only when the password changes and is not already bcrypt-hashed
  if (this.isModified('password') && this.password && !this.password.startsWith('$2')) {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
  }

  // Sync avatarUrl inside professionalDetails and usage
  if (this.avatarUrl) {
    if (this.professionalDetails) {
      this.professionalDetails.avatarUrl = this.avatarUrl;
    }
    if (this.usage) {
      this.usage.avatarUrl = this.avatarUrl;
    }
  }
});

// Instance method to compare password
userSchema.methods.matchPassword = async function (enteredPassword) {
  if (!this.password || !enteredPassword) return false;
  return await bcrypt.compare(enteredPassword, this.password);
};

// Instance method to check brute-force lockout status
userSchema.methods.isLocked = function () {
  return Boolean(this.lockUntil && this.lockUntil > new Date());
};

// Safe JSON representation for auth responses (never leaks password or sensitive hashes)
userSchema.methods.toAuthJSON = function () {
  const effectiveRoles = Array.isArray(this.roles) && this.roles.length > 0 ? this.roles : [this.role || 'PATIENT'];
  const isDoctor = this.role === 'DOCTOR' || effectiveRoles.includes('DOCTOR');
  const isAdmin = this.role === 'ADMIN' || effectiveRoles.includes('ADMIN') || effectiveRoles.includes('SUPER_ADMIN');
  return {
    id: this._id,
    _id: this._id,
    userId: this.userId || this._id,
    roleId: this.roleId,
    name: this.name || this.fullName,
    fullName: this.fullName || this.name,
    phone: this.phone || '',
    healthId: this.healthId || '',
    age: this.age,
    dob: this.dob || '',
    gender: this.gender || '',
    address: this.address || '',
    email: this.email,
    normalizedEmail: this.normalizedEmail || this.email,
    role: this.role,
    roles: effectiveRoles,
    roleStatuses: this.roleStatuses || { [this.role || 'PATIENT']: isDoctor ? (this.doctorVerification?.status || 'PENDING') : 'ACTIVE' },
    isActive: this.isActive !== false && this.accountStatus !== 'SUSPENDED',
    emailVerified: Boolean(this.emailVerified),
    verified: Boolean(this.verified || this.emailVerified),
    twoFactorEnabled: Boolean(this.twoFactorEnabled),
    accountStatus: this.accountStatus,
    onboarded: this.onboarded !== undefined ? Boolean(this.onboarded) : true,
    ...(this.onboardingStep ? { onboardingStep: this.onboardingStep } : {}),
    ...(isAdmin ? {
      adminRole: this.adminRole || 'SUPER_ADMIN',
      adminPermissions: Array.isArray(this.adminPermissions) ? this.adminPermissions : undefined
    } : {}),
    doctorVerification: isDoctor ? (this.doctorVerification || null) : null,
    notificationPreferences: this.notificationPreferences || { inApp: true, email: true, appointmentReminders: true },
    privacySettings: this.privacySettings || { shareHealthSummaryOnBooking: false, allowEmergencyLookup: true, consentLogsEnabled: true },
    professionalDetails: this.professionalDetails || null,
    vehicleDetails: this.vehicleDetails,
    licenseDetails: this.licenseDetails,
    usage: this.usage,
    avatarUrl: this.avatarUrl || this.professionalDetails?.avatarUrl || this.usage?.avatarUrl || '',
    createdAt: this.createdAt,
    updatedAt: this.updatedAt
  };
};

const User = mongoose.model('User', userSchema);

module.exports = User;
