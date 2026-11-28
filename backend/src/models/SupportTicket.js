const mongoose = require('mongoose');

const supportTicketSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => `tkt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`
    },
    ticketNumber: {
      type: String,
      required: true,
      index: true,
      default: () => `JVX-TKT-${Math.floor(100000 + Math.random() * 900000)}`
    },
    userId: {
      type: String,
      required: true,
      index: true
    },
    userName: {
      type: String,
      required: true,
      trim: true
    },
    userEmail: {
      type: String,
      default: '',
      trim: true
    },
    userRole: {
      type: String,
      enum: ['PATIENT', 'DOCTOR', 'ADMIN'],
      default: 'PATIENT',
      index: true
    },
    category: {
      type: String,
      enum: ['Appointment', 'Doctor Verification', 'Health Records & Privacy', 'AI Assistant', 'Account & Login', 'Complaint', 'Technical Bug', 'Other'],
      default: 'Other'
    },
    subject: {
      type: String,
      required: [true, 'Ticket subject is required'],
      trim: true
    },
    description: {
      type: String,
      required: [true, 'Ticket description is required'],
      trim: true
    },
    priority: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'],
      default: 'MEDIUM'
    },
    status: {
      type: String,
      enum: ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'],
      default: 'OPEN',
      index: true
    },
    adminResponse: {
      type: String,
      default: ''
    },
    respondedBy: {
      type: String,
      default: ''
    },
    respondedAt: {
      type: Date,
      default: null
    }
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
  }
);

supportTicketSchema.virtual('id').get(function () {
  return this._id;
});

module.exports = mongoose.model('SupportTicket', supportTicketSchema);
