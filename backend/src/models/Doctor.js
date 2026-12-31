const mongoose = require('mongoose');

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      default: 'Point'
    },
    coordinates: {
      type: [Number],
      default: undefined
    }
  },
  { _id: false }
);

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

const doctorSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => new mongoose.Types.ObjectId().toString()
    },
    userId: {
      type: String,
      required: [true, 'Linked userId is required'],
      unique: true,
      index: true,
      ref: 'User'
    },
    doctorId: {
      type: String,
      trim: true,
      default: '',
      index: true
    },
    fullName: {
      type: String,
      trim: true,
      default: ''
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: ''
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    specialization: {
      type: String,
      trim: true,
      default: 'General Physician',
      index: true
    },
    qualification: {
      type: String,
      trim: true,
      default: ''
    },
    medicalRegistrationNumber: {
      type: String,
      trim: true,
      default: ''
    },
    registrationAuthority: {
      type: String,
      trim: true,
      default: 'State Medical Council'
    },
    experience: {
      type: Number,
      default: 0
    },
    consultationFee: {
      type: Number,
      default: 500
    },
    clinicName: {
      type: String,
      trim: true,
      default: ''
    },
    clinicAddress: {
      type: String,
      trim: true,
      default: ''
    },
    city: {
      type: String,
      trim: true,
      default: ''
    },
    state: {
      type: String,
      trim: true,
      default: ''
    },
    pincode: {
      type: String,
      trim: true,
      default: ''
    },
    location: {
      type: geoPointSchema,
      default: undefined
    },
    consultationTypes: {
      type: [String],
      default: () => ['In-Person', 'Video']
    },
    availableDays: {
      type: [String],
      default: () => ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
    },
    availableSlots: {
      type: [String],
      default: () => []
    },
    availabilityText: {
      type: String,
      trim: true,
      default: ''
    },
    slotDurationMinutes: {
      type: Number,
      default: 15
    },
    availabilitySchedule: {
      type: mongoose.Schema.Types.Mixed,
      default: undefined
    },
    blockedDates: {
      type: [String],
      default: () => []
    },
    about: {
      type: String,
      trim: true,
      default: ''
    },
    languages: {
      type: [String],
      default: () => ['English']
    },
    avatarUrl: {
      type: String,
      default: ''
    },
    verificationStatus: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'INFO_REQUESTED'],
      default: 'PENDING',
      index: true
    },
    onboarded: {
      type: Boolean,
      default: true
    },
    onboardingStep: {
      type: String,
      enum: ['PROFILE', 'AVAILABILITY', 'SUBMITTED', 'COMPLETED'],
      default: 'COMPLETED'
    },
    submittedForVerificationAt: {
      type: Date,
      default: null
    },
    verificationDocuments: {
      type: [mongoose.Schema.Types.Mixed],
      default: []
    },
    verificationHistory: {
      type: [verificationHistorySchema],
      default: []
    },
    approvedAt: {
      type: Date,
      default: null
    },
    approvedBy: {
      type: String,
      default: ''
    },
    approvedByName: {
      type: String,
      default: ''
    },
    rejectionReason: {
      type: String,
      default: ''
    },
    requestedInfoReason: {
      type: String,
      default: ''
    },
    infoRequestedAt: {
      type: Date,
      default: null
    }
  },
  {
    collection: 'doctors',
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

doctorSchema.virtual('id').get(function () {
  return this._id;
});

doctorSchema.index({ location: '2dsphere' }, { sparse: true });

// Strip incomplete GeoJSON location and prohibit password fields on doctor profiles
doctorSchema.pre('save', function () {
  if (this.location) {
    const coords = this.location.coordinates;
    const validCoords =
      Array.isArray(coords) &&
      coords.length === 2 &&
      Number.isFinite(Number(coords[0])) &&
      Number.isFinite(Number(coords[1]));
    if (!validCoords) {
      this.location = undefined;
    }
  }
  if (this.password !== undefined) this.password = undefined;
  if (this.passwordHash !== undefined) this.passwordHash = undefined;
});

const Doctor = mongoose.model('Doctor', doctorSchema);

module.exports = Doctor;
