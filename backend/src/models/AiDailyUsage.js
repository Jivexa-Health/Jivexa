const mongoose = require('mongoose');

/**
 * AI Daily Usage Tracking Schema
 * Tracks per-user daily usage counters, token metrics, model usage, and report hashes
 * aligned to India Standard Time (IST - UTC+05:30) midnight rollover.
 */
const aiDailyUsageSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true
    },
    // IST Date key format: 'YYYY-MM-DD'
    dateKey: {
      type: String,
      required: true,
      index: true
    },
    // 1. AI Report Analyzer Daily Counter
    reportAnalysesCount: {
      type: Number,
      default: 0,
      min: 0
    },
    // Hashes of documents analyzed today to allow deduplication and prevent charging same report twice
    reportHashes: {
      type: [String],
      default: []
    },
    // 2. Health AI Chatbot Daily Counter
    chatbotRequestsCount: {
      type: Number,
      default: 0,
      min: 0
    },
    // 3. Report Assistant Chat Daily Counter
    reportChatRequestsCount: {
      type: Number,
      default: 0,
      min: 0
    },
    // Token consumption details
    tokens: {
      promptTokens: { type: Number, default: 0 },
      candidateTokens: { type: Number, default: 0 },
      totalTokens: { type: Number, default: 0 },
      exactRecorded: { type: Boolean, default: false }
    },
    // Model usage breakdown: e.g. { 'gemini-2.5-flash': 5, 'gemini-3.5-flash-lite': 1 }
    modelUsage: {
      type: Map,
      of: Number,
      default: {}
    },
    lastUpdated: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
);

// Compound unique index so each user has at most one record per IST day
aiDailyUsageSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

module.exports = mongoose.model('AiDailyUsage', aiDailyUsageSchema);
