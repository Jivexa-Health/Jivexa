const mongoose = require('mongoose');

const systemSettingSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: 'global_platform_settings'
    },
    maintenanceMode: {
      type: Boolean,
      default: false
    },
    maintenanceMessage: {
      type: String,
      default: ''
    },
    allowDoctorRegistration: {
      type: Boolean,
      default: true
    },
    allowPatientRegistration: {
      type: Boolean,
      default: true
    },
    requireNmcVerification: {
      type: Boolean,
      default: true
    },
    sessionTimeoutMinutes: {
      type: Number,
      default: 10080
    },
    updatedBy: {
      type: String,
      default: ''
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('SystemSetting', systemSettingSchema);
