const mongoose = require('mongoose');

const emergencyContactSchema = new mongoose.Schema(
  {
    name: { type: String, trim: true, default: '' },
    relation: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' }
  },
  { _id: false }
);

const patientSchema = new mongoose.Schema(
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
    patientId: {
      type: String,
      trim: true,
      default: '',
      index: true
    },
    healthId: {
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
    dateOfBirth: {
      type: String,
      trim: true,
      default: ''
    },
    gender: {
      type: String,
      trim: true,
      default: ''
    },
    phone: {
      type: String,
      trim: true,
      default: ''
    },
    address: {
      type: String,
      trim: true,
      default: ''
    },
    bloodGroup: {
      type: String,
      trim: true,
      default: ''
    },
    emergencyContacts: {
      type: [emergencyContactSchema],
      default: []
    },
    allergies: {
      type: [String],
      default: []
    },
    medicalProfile: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  },
  {
    collection: 'patients',
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

patientSchema.virtual('id').get(function () {
  return this._id;
});

// Ensure no password or authentication secret fields can ever be persisted on patient profiles
patientSchema.pre('save', function () {
  if (this.password !== undefined) this.password = undefined;
  if (this.passwordHash !== undefined) this.passwordHash = undefined;
});

const Patient = mongoose.model('Patient', patientSchema);

module.exports = Patient;
