const mongoose = require('mongoose');

const platformNotificationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    },
    title: {
      type: String,
      required: true,
      trim: true
    },
    message: {
      type: String,
      required: true,
      trim: true
    },
    type: {
      type: String,
      enum: ['ANNOUNCEMENT', 'MAINTENANCE', 'VERIFICATION', 'ALERT'],
      default: 'ANNOUNCEMENT',
      index: true
    },
    targetAudience: {
      type: String,
      enum: ['ALL', 'PATIENTS', 'DOCTORS', 'ADMINS', 'USER'],
      default: 'ALL',
      index: true
    },
    targetUserId: {
      type: String,
      default: '',
      index: true
    },
    createdBy: {
      type: String,
      default: 'SYSTEM'
    },
    isRead: {
      type: Boolean,
      default: false
    },
    active: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

platformNotificationSchema.virtual('id').get(function () {
  return this._id;
});

module.exports = mongoose.model('PlatformNotification', platformNotificationSchema);
