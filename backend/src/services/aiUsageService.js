const crypto = require('crypto');
const config = require('../config/env');
const AiDailyUsage = require('../models/AiDailyUsage');
const { MongoDb } = require('./mongoDbService');
const { isDatabaseConnected } = require('../config/db');

const isStrictProductionDb = () => process.env.NODE_ENV === 'production';

const createDbUnavailableError = (operation = 'AI usage query', cause = null) => {
  const err = new Error(`MongoDB Atlas unavailable during ${operation}${cause?.message ? `: ${cause.message}` : ''}. In-memory fallback is disabled in production.`);
  err.code = 'DATABASE_UNAVAILABLE';
  err.statusCode = 503;
  return err;
};

/**
 * In-memory fallback cache for local development / offline unit tests ONLY (disabled when NODE_ENV=production)
 * Map<`${userId}:${dateKey}`, UsageDoc>
 */
const memoryDailyUsageStore = new Map();

/**
 * Default limits (configurable via process.env)
 */
const getDailyLimits = () => {
  return {
    dailyReportAnalysisLimit: parseInt(process.env.DAILY_REPORT_ANALYSIS_LIMIT, 10) || 3,
    dailyChatbotLimit: parseInt(process.env.DAILY_CHATBOT_LIMIT, 10) || 30,
    dailyReportChatLimit: parseInt(process.env.DAILY_REPORT_CHAT_LIMIT, 10) || 20
  };
};

/**
 * Returns the current date key in Indian Standard Time (IST, UTC+05:30)
 * Format: 'YYYY-MM-DD'
 */
const getIstDateKey = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  // IST offset is +5 hours 30 minutes = 330 minutes = 19,800,000 ms
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const istDate = new Date(d.getTime() + istOffsetMs);
  return istDate.toISOString().slice(0, 10);
};

/**
 * Calculates next 12:00 AM IST reset timestamp and remaining milliseconds
 */
const getIstNextReset = (date = new Date()) => {
  const d = date instanceof Date ? date : new Date(date);
  const istOffsetMs = (5 * 60 + 30) * 60 * 1000;
  const istNow = new Date(d.getTime() + istOffsetMs);

  // Next IST midnight: current IST year, month, date + 1, 00:00:00.000
  const nextIstMidnight = new Date(Date.UTC(
    istNow.getUTCFullYear(),
    istNow.getUTCMonth(),
    istNow.getUTCDate() + 1,
    0, 0, 0, 0
  ));

  // Convert next IST midnight back to UTC
  const resetUtcTimestamp = nextIstMidnight.getTime() - istOffsetMs;
  const msRemaining = Math.max(0, resetUtcTimestamp - d.getTime());

  const hoursRemaining = Math.floor(msRemaining / (1000 * 60 * 60));
  const minutesRemaining = Math.floor((msRemaining % (1000 * 60 * 60)) / (1000 * 60));

  return {
    resetTimestamp: resetUtcTimestamp,
    resetIso: new Date(resetUtcTimestamp).toISOString(),
    msRemaining,
    formattedRemaining: `${hoursRemaining}h ${minutesRemaining}m`
  };
};

/**
 * Compute SHA-256 hash of normalized report text for deduplication
 */
const computeReportHash = (text) => {
  if (!text || typeof text !== 'string') return '';
  // Normalize whitespace and lowercase to handle slight spacing variances
  const clean = text.toLowerCase().replace(/\s+/g, ' ').trim();
  return crypto.createHash('sha256').update(clean).digest('hex');
};

/**
 * Helper to get or initialize an in-memory usage doc
 */
const getMemoryUsage = (userId, dateKey) => {
  const key = `${userId}:${dateKey}`;
  if (!memoryDailyUsageStore.has(key)) {
    memoryDailyUsageStore.set(key, {
      userId,
      dateKey,
      reportAnalysesCount: 0,
      reportHashes: [],
      chatbotRequestsCount: 0,
      reportChatRequestsCount: 0,
      tokens: { promptTokens: 0, candidateTokens: 0, totalTokens: 0, exactRecorded: false },
      modelUsage: {},
      lastUpdated: new Date()
    });
  }
  return memoryDailyUsageStore.get(key);
};

/**
 * Get current user daily usage record for today's IST key
 */
const getUserDailyUsage = async (userId, customDateKey = null) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = customDateKey || getIstDateKey();

  if (isStrictProductionDb() && !isDatabaseConnected()) {
    throw createDbUnavailableError('getUserDailyUsage');
  }

  if (isDatabaseConnected()) {
    try {
      let doc = await AiDailyUsage.findOne({ userId: id, dateKey }).lean();
      if (!doc) {
        doc = await AiDailyUsage.findOneAndUpdate(
          { userId: id, dateKey },
          {
            $setOnInsert: {
              userId: id,
              dateKey,
              reportAnalysesCount: 0,
              reportHashes: [],
              chatbotRequestsCount: 0,
              reportChatRequestsCount: 0,
              'tokens.promptTokens': 0,
              'tokens.candidateTokens': 0,
              'tokens.totalTokens': 0,
              'tokens.exactRecorded': false,
              modelUsage: {},
              lastUpdated: new Date()
            }
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        ).lean();
      }
      return doc;
    } catch (e) {
      if (isStrictProductionDb()) {
        throw createDbUnavailableError('getUserDailyUsage', e);
      }
      console.warn('[AI Usage Service] DB lookup failed, using memory store:', e.message);
    }
  }

  return getMemoryUsage(id, dateKey);
};

/**
 * Check and reserve slot for AI Report Analysis
 * Deduplication: If the identical report hash has already been processed today, allows without decrementing limit.
 * Return: { allowed: boolean, isDuplicate: boolean, hash: string, used: number, limit: number, remaining: number, resetAt: string }
 */
const checkAndReserveReportAnalysis = async (userId, reportText) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = getIstDateKey();
  const limits = getDailyLimits();
  const limit = limits.dailyReportAnalysisLimit;
  const hash = computeReportHash(reportText);
  const resetInfo = getIstNextReset();

  if (isStrictProductionDb() && !isDatabaseConnected()) {
    throw createDbUnavailableError('checkAndIncrementChatbot');
  }

  if (isDatabaseConnected()) {
    try {
      // 1. Check if user already analyzed this exact report today
      const existing = await AiDailyUsage.findOne({ userId: id, dateKey });
      if (existing && existing.reportHashes && existing.reportHashes.includes(hash)) {
        return {
          allowed: true,
          isDuplicate: true,
          hash,
          used: existing.reportAnalysesCount,
          limit,
          remaining: Math.max(0, limit - existing.reportAnalysesCount),
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining
        };
      }

      // 2. Atomically check limit and increment counter
      const updated = await AiDailyUsage.findOneAndUpdate(
        {
          userId: id,
          dateKey,
          reportAnalysesCount: { $lt: limit }
        },
        {
          $inc: { reportAnalysesCount: 1 },
          $addToSet: { reportHashes: hash },
          $set: { lastUpdated: new Date() }
        },
        { new: true, upsert: false }
      );

      if (updated) {
        return {
          allowed: true,
          isDuplicate: false,
          hash,
          used: updated.reportAnalysesCount,
          limit,
          remaining: Math.max(0, limit - updated.reportAnalysesCount),
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining
        };
      }

      // If document did not exist yet, attempt insert with 1
      const countCheck = existing ? existing.reportAnalysesCount : 0;
      if (countCheck >= limit) {
        return {
          allowed: false,
          isDuplicate: false,
          hash,
          used: countCheck,
          limit,
          remaining: 0,
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining,
          reason: 'DAILY_REPORT_LIMIT_REACHED',
          message: `Daily report analysis limit reached (${limit}/${limit} reports used). Your allowance resets at 12:00 AM IST.`
        };
      }

      // Upsert initial entry
      const created = await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey },
        {
          $inc: { reportAnalysesCount: 1 },
          $addToSet: { reportHashes: hash },
          $set: { lastUpdated: new Date() }
        },
        { new: true, upsert: true }
      );

      return {
        allowed: true,
        isDuplicate: false,
        hash,
        used: created.reportAnalysesCount,
        limit,
        remaining: Math.max(0, limit - created.reportAnalysesCount),
        resetAt: resetInfo.resetIso,
        formattedReset: resetInfo.formattedRemaining
      };
    } catch (e) {
      if (isStrictProductionDb()) {
        throw createDbUnavailableError('checkAndReserveReportAnalysis', e);
      }
      console.warn('[AI Usage Service] DB check failed, using memory store:', e.message);
    }
  }

  // In-Memory Fallback
  const mem = getMemoryUsage(id, dateKey);
  if (mem.reportHashes.includes(hash)) {
    return {
      allowed: true,
      isDuplicate: true,
      hash,
      used: mem.reportAnalysesCount,
      limit,
      remaining: Math.max(0, limit - mem.reportAnalysesCount),
      resetAt: resetInfo.resetIso,
      formattedReset: resetInfo.formattedRemaining
    };
  }

  if (mem.reportAnalysesCount >= limit) {
    return {
      allowed: false,
      isDuplicate: false,
      hash,
      used: mem.reportAnalysesCount,
      limit,
      remaining: 0,
      resetAt: resetInfo.resetIso,
      formattedReset: resetInfo.formattedRemaining,
      reason: 'DAILY_REPORT_LIMIT_REACHED',
      message: `Daily report analysis limit reached (${limit}/${limit} reports used). Your allowance resets at 12:00 AM IST.`
    };
  }

  mem.reportAnalysesCount += 1;
  mem.reportHashes.push(hash);
  mem.lastUpdated = new Date();

  return {
    allowed: true,
    isDuplicate: false,
    hash,
    used: mem.reportAnalysesCount,
    limit,
    remaining: Math.max(0, limit - mem.reportAnalysesCount),
    resetAt: resetInfo.resetIso,
    formattedReset: resetInfo.formattedRemaining
  };
};

/**
 * Release reserved report slot if request rejected before AI analysis (e.g. malformed or invalid non-medical document)
 */
const releaseReportAnalysisReservation = async (userId, hash) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = getIstDateKey();

  if (isStrictProductionDb() && !isDatabaseConnected()) {
    throw createDbUnavailableError('releaseReportAnalysisReservation');
  }

  if (isDatabaseConnected()) {
    try {
      await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey, reportAnalysesCount: { $gt: 0 } },
        {
          $inc: { reportAnalysesCount: -1 },
          $pull: { reportHashes: hash },
          $set: { lastUpdated: new Date() }
        }
      );
      return;
    } catch (e) {
      if (isStrictProductionDb()) {
        throw createDbUnavailableError('releaseReportAnalysisReservation', e);
      }
      console.warn('[AI Usage Service] DB release error:', e.message);
    }
  }

  const mem = getMemoryUsage(id, dateKey);
  if (mem.reportAnalysesCount > 0) {
    mem.reportAnalysesCount -= 1;
  }
  const idx = mem.reportHashes.indexOf(hash);
  if (idx >= 0) {
    mem.reportHashes.splice(idx, 1);
  }
};

/**
 * Check and increment Chatbot Request
 */
const checkAndIncrementChatbot = async (userId) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = getIstDateKey();
  const limits = getDailyLimits();
  const limit = limits.dailyChatbotLimit;
  const resetInfo = getIstNextReset();

  if (isStrictProductionDb() && !isDatabaseConnected()) {
    throw createDbUnavailableError('checkAndIncrementChatbot');
  }

  if (isDatabaseConnected()) {
    try {
      const updated = await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey, chatbotRequestsCount: { $lt: limit } },
        {
          $inc: { chatbotRequestsCount: 1 },
          $set: { lastUpdated: new Date() }
        },
        { new: true, upsert: false }
      );

      if (updated) {
        return {
          allowed: true,
          used: updated.chatbotRequestsCount,
          limit,
          remaining: Math.max(0, limit - updated.chatbotRequestsCount),
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining
        };
      }

      const existing = await AiDailyUsage.findOne({ userId: id, dateKey });
      const current = existing ? existing.chatbotRequestsCount : 0;
      if (current >= limit) {
        return {
          allowed: false,
          used: current,
          limit,
          remaining: 0,
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining,
          reason: 'DAILY_CHATBOT_LIMIT_REACHED',
          message: `Daily Health AI chatbot limit reached (${limit}/${limit} requests used). Your allowance resets at 12:00 AM IST.`
        };
      }

      // Initial upsert
      const created = await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey },
        {
          $inc: { chatbotRequestsCount: 1 },
          $set: { lastUpdated: new Date() }
        },
        { new: true, upsert: true }
      );

      return {
        allowed: true,
        used: created.chatbotRequestsCount,
        limit,
        remaining: Math.max(0, limit - created.chatbotRequestsCount),
        resetAt: resetInfo.resetIso,
        formattedReset: resetInfo.formattedRemaining
      };
    } catch (e) {
      if (isStrictProductionDb()) {
        throw createDbUnavailableError('checkAndIncrementChatbot', e);
      }
      console.warn('[AI Usage Service] DB chatbot check failed:', e.message);
    }
  }

  const mem = getMemoryUsage(id, dateKey);
  if (mem.chatbotRequestsCount >= limit) {
    return {
      allowed: false,
      used: mem.chatbotRequestsCount,
      limit,
      remaining: 0,
      resetAt: resetInfo.resetIso,
      formattedReset: resetInfo.formattedRemaining,
      reason: 'DAILY_CHATBOT_LIMIT_REACHED',
      message: `Daily Health AI chatbot limit reached (${limit}/${limit} requests used). Your allowance resets at 12:00 AM IST.`
    };
  }

  mem.chatbotRequestsCount += 1;
  mem.lastUpdated = new Date();
  return {
    allowed: true,
    used: mem.chatbotRequestsCount,
    limit,
    remaining: Math.max(0, limit - mem.chatbotRequestsCount),
    resetAt: resetInfo.resetIso,
    formattedReset: resetInfo.formattedRemaining
  };
};

/**
 * Check and increment Report Assistant Chat Request
 */
const checkAndIncrementReportChat = async (userId) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = getIstDateKey();
  const limits = getDailyLimits();
  const limit = limits.dailyReportChatLimit;
  const resetInfo = getIstNextReset();

  if (isStrictProductionDb() && !isDatabaseConnected()) {
    throw createDbUnavailableError('checkAndIncrementChatbot');
  }

  if (isDatabaseConnected()) {
    try {
      const updated = await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey, reportChatRequestsCount: { $lt: limit } },
        {
          $inc: { reportChatRequestsCount: 1 },
          $set: { lastUpdated: new Date() }
        },
        { new: true, upsert: false }
      );

      if (updated) {
        return {
          allowed: true,
          used: updated.reportChatRequestsCount,
          limit,
          remaining: Math.max(0, limit - updated.reportChatRequestsCount),
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining
        };
      }

      const existing = await AiDailyUsage.findOne({ userId: id, dateKey });
      const current = existing ? existing.reportChatRequestsCount : 0;
      if (current >= limit) {
        return {
          allowed: false,
          used: current,
          limit,
          remaining: 0,
          resetAt: resetInfo.resetIso,
          formattedReset: resetInfo.formattedRemaining,
          reason: 'DAILY_REPORT_CHAT_LIMIT_REACHED',
          message: `Daily Report Chatbot consultation limit reached (${limit}/${limit} queries used). Your allowance resets at 12:00 AM IST.`
        };
      }

      // Initial upsert
      const created = await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey },
        {
          $inc: { reportChatRequestsCount: 1 },
          $set: { lastUpdated: new Date() }
        },
        { new: true, upsert: true }
      );

      return {
        allowed: true,
        used: created.reportChatRequestsCount,
        limit,
        remaining: Math.max(0, limit - created.reportChatRequestsCount),
        resetAt: resetInfo.resetIso,
        formattedReset: resetInfo.formattedRemaining
      };
    } catch (e) {
      if (isStrictProductionDb()) {
        throw createDbUnavailableError('checkAndIncrementReportChat', e);
      }
      console.warn('[AI Usage Service] DB report chat check failed:', e.message);
    }
  }

  const mem = getMemoryUsage(id, dateKey);
  if (mem.reportChatRequestsCount >= limit) {
    return {
      allowed: false,
      used: mem.reportChatRequestsCount,
      limit,
      remaining: 0,
      resetAt: resetInfo.resetIso,
      formattedReset: resetInfo.formattedRemaining,
      reason: 'DAILY_REPORT_CHAT_LIMIT_REACHED',
      message: `Daily Report Chatbot consultation limit reached (${limit}/${limit} queries used). Your allowance resets at 12:00 AM IST.`
    };
  }

  mem.reportChatRequestsCount += 1;
  mem.lastUpdated = new Date();
  return {
    allowed: true,
    used: mem.reportChatRequestsCount,
    limit,
    remaining: Math.max(0, limit - mem.reportChatRequestsCount),
    resetAt: resetInfo.resetIso,
    formattedReset: resetInfo.formattedRemaining
  };
};

/**
 * Record token and model usage metrics after successful generation
 */
const recordServiceMetrics = async (userId, serviceType, metadata = {}) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = getIstDateKey();

  const promptTokens = parseInt(metadata.inputTokens || metadata.promptTokens, 10) || 0;
  const candidateTokens = parseInt(metadata.outputTokens || metadata.candidateTokens, 10) || 0;
  const totalTokens = promptTokens + candidateTokens;
  const exactRecorded = Boolean(metadata.exactRecorded);
  const modelName = metadata.modelUsed || metadata.model || 'gemini-2.5-flash';

  if (isStrictProductionDb() && !isDatabaseConnected()) {
    throw createDbUnavailableError('recordServiceMetrics');
  }

  if (isDatabaseConnected()) {
    try {
      const incPayload = {
        'tokens.promptTokens': promptTokens,
        'tokens.candidateTokens': candidateTokens,
        'tokens.totalTokens': totalTokens
      };
      if (exactRecorded) {
        incPayload['tokens.exactRecorded'] = true;
      }
      if (modelName) {
        incPayload[`modelUsage.${modelName.replace(/\./g, '_')}`] = 1;
      }

      await AiDailyUsage.findOneAndUpdate(
        { userId: id, dateKey },
        {
          $inc: incPayload,
          $set: { lastUpdated: new Date() }
        },
        { upsert: true }
      );
      return;
    } catch (e) {
      if (isStrictProductionDb()) {
        throw createDbUnavailableError('recordServiceMetrics', e);
      }
      console.warn('[AI Usage Service] DB record metric failed:', e.message);
    }
  }

  const mem = getMemoryUsage(id, dateKey);
  mem.tokens.promptTokens += promptTokens;
  mem.tokens.candidateTokens += candidateTokens;
  mem.tokens.totalTokens += totalTokens;
  if (exactRecorded) mem.tokens.exactRecorded = true;
  mem.modelUsage[modelName] = (mem.modelUsage[modelName] || 0) + 1;
  mem.lastUpdated = new Date();
};

/**
 * Full usage status payload for frontend GET /api/ai/usage
 */
const getFullUsageSummary = async (userId) => {
  const id = userId ? String(userId) : 'anonymous_user';
  const dateKey = getIstDateKey();
  const limits = getDailyLimits();
  const resetInfo = getIstNextReset();

  const usageDoc = await getUserDailyUsage(id, dateKey);

  const reportUsed = usageDoc?.reportAnalysesCount || 0;
  const chatbotUsed = usageDoc?.chatbotRequestsCount || 0;
  const reportChatUsed = usageDoc?.reportChatRequestsCount || 0;

  return {
    userId: id,
    dateKey,
    istTime: new Date(Date.now() + 5.5 * 3600000).toISOString(),
    resetAt: resetInfo.resetIso,
    msRemaining: resetInfo.msRemaining,
    formattedRemaining: resetInfo.formattedRemaining,
    reportAnalysis: {
      used: reportUsed,
      limit: limits.dailyReportAnalysisLimit,
      remaining: Math.max(0, limits.dailyReportAnalysisLimit - reportUsed),
      percentage: Math.min(100, Math.round((reportUsed / limits.dailyReportAnalysisLimit) * 100)),
      limitReached: reportUsed >= limits.dailyReportAnalysisLimit
    },
    chatbot: {
      used: chatbotUsed,
      limit: limits.dailyChatbotLimit,
      remaining: Math.max(0, limits.dailyChatbotLimit - chatbotUsed),
      percentage: Math.min(100, Math.round((chatbotUsed / limits.dailyChatbotLimit) * 100)),
      limitReached: chatbotUsed >= limits.dailyChatbotLimit
    },
    reportChat: {
      used: reportChatUsed,
      limit: limits.dailyReportChatLimit,
      remaining: Math.max(0, limits.dailyReportChatLimit - reportChatUsed),
      percentage: Math.min(100, Math.round((reportChatUsed / limits.dailyReportChatLimit) * 100)),
      limitReached: reportChatUsed >= limits.dailyReportChatLimit
    },
    tokens: usageDoc?.tokens || { promptTokens: 0, candidateTokens: 0, totalTokens: 0, exactRecorded: false },
    modelUsage: usageDoc?.modelUsage || {}
  };
};

module.exports = {
  getDailyLimits,
  getIstDateKey,
  getIstNextReset,
  computeReportHash,
  getUserDailyUsage,
  checkAndReserveReportAnalysis,
  releaseReportAnalysisReservation,
  checkAndIncrementChatbot,
  checkAndIncrementReportChat,
  recordServiceMetrics,
  getFullUsageSummary,
  _resetMemoryStore: () => memoryDailyUsageStore.clear()
};
