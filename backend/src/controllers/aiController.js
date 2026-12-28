/**
 * JIVEXA Enterprise High-Availability AI Controller
 * Handles SSE chat streaming, rate limiting, real-time deep report analysis,
 * and authenticated medical report persistence with doctor-patient access control.
 */

const crypto = require('crypto');
const { performance } = require('perf_hooks');
const { streamGeneralChatbot, streamReportChatbot, streamLiveAiResponse, analyzeReportWithAI, aiMetrics } = require('../services/aiService');
const { getUserUsage, checkTokenLimit, recordTokenUsage, upgradeSubscription, FREE_TIER_TOKEN_LIMIT } = require('../services/tokenUsageService');
const {
  checkAndReserveReportAnalysis,
  releaseReportAnalysisReservation,
  checkAndIncrementChatbot,
  checkAndIncrementReportChat,
  recordServiceMetrics,
  getFullUsageSummary
} = require('../services/aiUsageService');
const { MongoDb } = require('../services/mongoDbService');
const { isDatabaseConnected } = require('../config/db');
const User = require('../models/User');
const config = require('../config/env');

// Helper to extract user-declared names
const extractNameFromText = (text) => {
  if (!text || typeof text !== 'string') return null;
  const clean = text.trim();

  const questionWords = /\b(kya|what|kaun|who|batao|bataiye|tell|know|pata|yaad|remember|check)\b/i;
  if (clean.includes('?') || questionWords.test(clean)) {
    return null;
  }

  const patterns = [
    /(?:mera|merar|mari|mere)\s+(?:naam|name)\s+(?:hai\s+)?([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)/i,
    /(?:my\s+name\s+is|i\s+am|im|call\s+me)\s+([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)/i,
    /(?:main|mai)\s+([A-Za-z]{2,20})\s+(?:hoon|hu)/i,
    /(?:naam|name)\s*[:=]\s*([A-Za-z]{2,20}(?:\s+[A-Za-z]{2,20})?)/i
  ];

  const stopWords = new Set([
    'hai', 'hu', 'hoon', 'kya', 'batao', 'doctor', 'patient', 'jivexa', 'ai', 'fever', 'cough',
    'headache', 'pain', 'hello', 'namaste', 'test', 'report', 'here', 'please', 'sir', 'madam',
    'ok', 'okay', 'yes', 'no', 'not', 'the', 'is', 'a', 'an', 'this', 'that'
  ]);

  for (const regex of patterns) {
    const match = clean.match(regex);
    if (match && match[1]) {
      let candidate = match[1].trim();
      candidate = candidate.replace(/\s+(?:hai|hu|hoon)$/i, '').replace(/[.,!?;:]+$/, '').trim();
      const parts = candidate.split(/\s+/);
      const validParts = parts.filter(p => !stopWords.has(p.toLowerCase()) && /^[A-Za-z]{2,20}$/.test(p));
      if (validParts.length > 0) {
        return validParts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
      }
    }
  }

  return null;
};

// Per-user rate limiting memory map (max 10 requests / minute)
const rateLimitMap = new Map();
const MAX_REQUESTS_PER_MINUTE = 10;

const checkRateLimit = (userId) => {
  const now = Date.now();
  const id = userId || 'anonymous_user';
  if (!rateLimitMap.has(id)) {
    rateLimitMap.set(id, []);
  }

  const timestamps = rateLimitMap.get(id).filter(t => now - t < 60000);
  if (timestamps.length >= MAX_REQUESTS_PER_MINUTE) {
    return false;
  }

  timestamps.push(now);
  rateLimitMap.set(id, timestamps);
  return true;
};

/**
 * Streaming SSE AI Chat Controller (Doctor-Style & Health-Only)
 */
const handleChatRequest = async (req, res) => {
  const reqStart = performance.now();
  // Strictly authenticate from verified JWT middleware (req.user) to enforce patient isolation
  const user = req.user || null;
  const userId = user ? String(user._id || user.id) : 'anonymous_user';
  const userProfile = user ? {
    id: String(user._id || user.id),
    name: user.name,
    age: user.age || null,
    role: user.role || 'PATIENT'
  } : null;

  const { message, history, conversationId, reportContext } = req.body;

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Message content is required' });
  }

  // Input size safety validation (max 10,000 characters)
  if (message.length > 10000) {
    return res.status(400).json({
      error: 'Message length exceeds the maximum allowed limit of 10,000 characters.',
      oversized: true
    });
  }

  const safeHistory = Array.isArray(history)
    ? history.filter(h => h && typeof (h.text || h.content || h.message) === 'string').slice(-16)
    : [];

  const rateKey = user ? userId : `anonymous_${req.ip || 'local'}`;

  // 1. Rate Limiting Check
  if (!checkRateLimit(rateKey)) {
    return res.status(429).json({
      error: 'Too many requests. Please wait a moment before sending another message.',
      rateLimited: true
    });
  }

  // 1b. Daily Report Chat Limit Check (Resets at 12:00 AM IST)
  const dailyReportChatCheck = await checkAndIncrementReportChat(userId);
  if (!dailyReportChatCheck.allowed) {
    return res.status(429).json({
      error: dailyReportChatCheck.message,
      errorCode: 'DAILY_REPORT_CHAT_LIMIT_EXCEEDED',
      dailyLimitReached: true,
      limit: dailyReportChatCheck.limit,
      used: dailyReportChatCheck.used,
      remaining: 0,
      resetAt: dailyReportChatCheck.resetAt,
      formattedReset: dailyReportChatCheck.formattedReset
    });
  }

  // 2. Token Limit Check
  const limitCheck = checkTokenLimit(userId);
  if (!limitCheck.allowed) {
    return res.status(429).json({
      error: 'AI token limit reached for this billing period.',
      limitReached: true,
      tokensUsed: limitCheck.tokensUsed,
      maxTokens: limitCheck.maxTokens,
      subscriptionStatus: limitCheck.subscriptionStatus
    });
  }

  // 3. Non-blocking User Name Declaration Update (in-memory userProfile updated immediately)
  const declaredName = extractNameFromText(message);
  if (declaredName && user) {
    user.name = declaredName;
    if (userProfile) userProfile.name = declaredName;
    User.findByIdAndUpdate(user._id, { name: declaredName }).catch(() => {});
  }

  // 4. Only query cross-conversation memory when user.name is missing AND user explicitly asks for their name
  let crossConversationContext = '';
  const asksForName = /\b(mera\s+naam|mera\s+name|what\s+is\s+my\s+name|do\s+you\s+know\s+my\s+name)\b/i.test(message);
  if (user && !user.name && asksForName && isDatabaseConnected()) {
    try {
      const pastConvs = await MongoDb.conversations.find({ userId: String(user._id) });
      if (Array.isArray(pastConvs) && pastConvs.length > 0) {
        for (const c of pastConvs.slice(0, 5)) {
          if (c._id === conversationId) continue;
          const firstUserMsg = c.messages?.find(m => m.sender === 'user')?.text;
          const nameMatch = firstUserMsg ? extractNameFromText(firstUserMsg) : null;
          if (nameMatch) {
            crossConversationContext = `User previously stated their name is: ${nameMatch}`;
            break;
          }
        }
      }
    } catch (memErr) {
      console.warn('[AI Controller] Memory lookup notice:', memErr.message);
    }
  }

  // Setup Server-Sent Events (SSE) streaming headers with proxy buffering disabled
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders && res.flushHeaders();

  let isResponseActive = true;
  res.on('close', () => {
    isResponseActive = false;
  });

  try {
    const aiResult = await streamLiveAiResponse(
      message,
      safeHistory,
      (chunk) => {
        if (isResponseActive && !res.writableEnded) {
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        }
      },
      userProfile,
      crossConversationContext,
      reportContext
    );

    const updatedUsage = recordTokenUsage(userId, aiResult.inputTokens, aiResult.outputTokens);
    const totalRequestMs = Math.round((performance.now() - reqStart) * 100) / 100;
    const geminiMs = aiResult.timing?.geminiMs ?? 0;

    // Emit final SSE completion event immediately so client is not blocked by DB persistence
    if (isResponseActive && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        done: true,
        provider: aiResult.provider,
        replaceText: aiResult.replaceText || null,
        errorCode: aiResult.errorCode || null,
        tokensUsed: updatedUsage.tokensUsedThisPeriod,
        subscriptionStatus: updatedUsage.subscriptionStatus,
        isEmergency: aiResult.isEmergency || false,
        suggestions: aiResult.suggestions || [],
        structuredData: aiResult.structuredData || null,
        timing: {
          requestMs: totalRequestMs,
          geminiMs,
          ttftMs: aiResult.timing?.ttftMs ?? 0,
          contextMs: aiResult.timing?.contextMs ?? 0
        }
      })}\n\n`);
    }

    // Persist conversation turn atomically (single upsert using safeHistory + new turn, avoiding extra pre-reads)
    if (user && conversationId && aiResult.text) {
      try {
        const authUserId = String(user._id || user.id);
        const convId = String(conversationId);
        const userMsgObj = {
          id: `msg_user_${Date.now()}`,
          sender: 'user',
          text: message.trim(),
          timestamp: new Date()
        };
        const aiMsgObj = {
          id: `msg_ai_${Date.now() + 1}`,
          sender: 'ai',
          text: aiResult.text,
          timestamp: new Date(),
          provider: aiResult.provider || 'JIVEXA Health AI',
          isEmergency: Boolean(aiResult.isEmergency)
        };
        const priorMessages = safeHistory.map((h, i) => ({
          id: `msg_hist_${Date.now()}_${i}`,
          sender: h.sender === 'user' ? 'user' : 'ai',
          text: String(h.text || h.content || h.message || '').trim(),
          timestamp: new Date()
        })).filter(m => m.text);
        const title = (priorMessages[0]?.text || message.trim()).slice(0, 32) + ((priorMessages[0]?.text || message.trim()).length > 32 ? '...' : '');
        await MongoDb.conversations.upsert(convId, authUserId, {
          title,
          messages: [...priorMessages, userMsgObj, aiMsgObj]
        });
      } catch (saveErr) {
        if (saveErr.message === 'Unauthorized conversation update') {
          console.warn('[AI Controller] Blocked cross-patient conversation write attempt');
        } else {
          console.warn('[AI Controller Auto-Persist Notice]:', saveErr.message);
        }
      }
    }

    console.log(`[JIVEXA Chat Request] requestMs=${totalRequestMs} geminiMs=${geminiMs} ttftMs=${aiResult.timing?.ttftMs ?? 0} usedModel=${aiResult.modelUsed || 'none'} fallbackUsed=${Boolean(aiResult.fallbackUsed)} status=${aiResult.errorCode || 'ok'}`);

    if (isResponseActive && !res.writableEnded) {
      res.end();
    }
  } catch (error) {
    const totalRequestMs = Math.round((performance.now() - reqStart) * 100) / 100;
    console.error(`[JIVEXA AI Controller Error] requestMs=${totalRequestMs} err=${error.message}`);
    aiMetrics.errors++;
    if (isResponseActive && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        error: "We're experiencing a temporary issue with our AI service. Please try again in a little while.",
        errorCode: 'AI_TEMPORARILY_UNAVAILABLE',
        suggestions: [],
        done: true
      })}\n\n`);
      res.end();
    }
  }
};

/**
 * Real-Time Deep Clinical Document Analyzer Endpoint
 */
/**
 * Streaming Medical Report Chatbot Endpoint (Chatbot B)
 * Context-locked on active verified medical report.
 * Uses GEMINI_REPORT_API_KEY (config.reportAi).
 */
const handleReportChatRequest = async (req, res) => {
  const user = req.user;
  const userId = user ? String(user._id || user.id) : (req.body.userId || 'anonymous_user');
  const userProfile = user ? {
    name: user.name || 'Patient',
    age: user.age || null,
    role: user.role || 'PATIENT'
  } : null;

  const { message, history, conversationId, reportContext } = req.body;

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Message content is required' });
  }

  if (message.length > 10000) {
    return res.status(400).json({
      error: 'Message length exceeds the maximum allowed limit of 10,000 characters.',
      oversized: true
    });
  }

  const safeHistory = Array.isArray(history)
    ? history.filter(h => h && typeof (h.text || h.content || h.message) === 'string').slice(-30)
    : [];

  const rateKey = user ? userId : `anonymous_${req.ip || 'local'}`;

  // 1. Rate Limiting Check
  if (!checkRateLimit(rateKey)) {
    return res.status(429).json({
      error: 'Too many requests. Please wait a moment before sending another message.',
      rateLimited: true
    });
  }

  // 1b. Daily Report Chat Limit Check (Resets at 12:00 AM IST)
  const dailyReportChatCheck = await checkAndIncrementReportChat(userId);
  if (!dailyReportChatCheck.allowed) {
    return res.status(429).json({
      error: dailyReportChatCheck.message,
      errorCode: 'DAILY_REPORT_CHAT_LIMIT_EXCEEDED',
      dailyLimitReached: true,
      limit: dailyReportChatCheck.limit,
      used: dailyReportChatCheck.used,
      remaining: 0,
      resetAt: dailyReportChatCheck.resetAt,
      formattedReset: dailyReportChatCheck.formattedReset
    });
  }

  // 2. Token Limit Check
  const limitCheck = checkTokenLimit(userId);
  if (!limitCheck.allowed) {
    return res.status(429).json({
      error: 'AI token limit reached for this billing period.',
      limitReached: true,
      tokensUsed: limitCheck.tokensUsed,
      maxTokens: limitCheck.maxTokens,
      subscriptionStatus: limitCheck.subscriptionStatus
    });
  }

  // 3. Security Verification: If a report ID is provided, verify patient ownership or doctor sharing
  const targetReportId = reportContext?.id || reportContext?.reportId;
  if (targetReportId) {
    if (!user) {
      return res.status(401).json({
        error: 'Authentication required: You must be logged in to consult on saved medical reports.',
        errorCode: 'AUTH_REQUIRED'
      });
    }

    try {
      const dbReport = await MongoDb.medicalReports.findById(targetReportId);
      if (!dbReport) {
        return res.status(404).json({
          error: 'Medical report not found or has been deleted from your vault.',
          errorCode: 'REPORT_NOT_FOUND'
        });
      }

      const isOwner = String(dbReport.patientId) === userId;
      const isSharedDoctor = user.role === 'DOCTOR' && Array.isArray(dbReport.sharedWithDoctors) &&
        dbReport.sharedWithDoctors.some(d => String(d.doctorId) === userId);
      if (!isOwner && !isSharedDoctor) {
        return res.status(403).json({
          error: 'Access denied: You are not authorized to query this medical report.',
          errorCode: 'REPORT_ACCESS_DENIED'
        });
      }
    } catch (e) {
      console.warn('[Report Chat Context Validation Warning]:', e.message);
    }
  }

  // Setup Server-Sent Events (SSE) streaming headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders && res.flushHeaders();

  let isResponseActive = true;
  res.on('close', () => {
    isResponseActive = false;
  });

  try {
    const aiResult = await streamReportChatbot(
      message,
      safeHistory,
      reportContext,
      (chunk) => {
        if (isResponseActive && !res.writableEnded) {
          res.write(`data: ${JSON.stringify({ chunk })}\n\n`);
        }
      },
      userProfile
    );

    // Record token usage and daily metrics
    const updatedUsage = recordTokenUsage(userId, aiResult.inputTokens, aiResult.outputTokens);
    recordServiceMetrics(userId, 'REPORT_CHAT', {
      inputTokens: aiResult.inputTokens,
      outputTokens: aiResult.outputTokens,
      exactRecorded: Boolean(aiResult.exactRecorded),
      modelUsed: aiResult.modelUsed || 'gemini-2.5-flash'
    }).catch(() => {});

    // Send final payload
    if (isResponseActive && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        done: true,
        provider: aiResult.provider,
        errorCode: aiResult.errorCode || null,
        tokensUsed: updatedUsage.tokensUsedThisPeriod,
        subscriptionStatus: updatedUsage.subscriptionStatus,
        isEmergency: aiResult.isEmergency || false,
        suggestions: aiResult.suggestions || [],
        structuredData: aiResult.structuredData || null
      })}\n\n`);
      res.end();
    }
    console.log(`[JIVEXA Report Chat] usedModel=${aiResult.modelUsed || 'none'} fallbackUsed=${Boolean(aiResult.fallbackUsed)} status=${aiResult.errorCode || 'ok'}`);
  } catch (error) {
    console.error('[JIVEXA Report Chat Controller Error]', error.message);
    aiMetrics.errors++;
    if (isResponseActive && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        error: "We're experiencing a temporary issue with our AI service. Please try again in a little while.",
        errorCode: 'AI_TEMPORARILY_UNAVAILABLE',
        suggestions: [],
        done: true
      })}\n\n`);
      res.end();
    }
  }
};

const resolveUsageUserId = (req) => {
  if (req.user) return String(req.user._id || req.user.id);
  return String(req.body?.userId || req.query?.userId || 'anonymous_user');
};

const computeCanonicalReportHash = ({ documentText = '', fileBase64 = '', fileName = '' }) => {
  const cleanText = String(documentText || '').replace(/\s+/g, ' ').trim();
  const cleanB64 = String(fileBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
  const source = cleanB64 ? `${cleanB64}:${cleanText}` : (cleanText || fileName || 'empty');
  return crypto.createHash('sha256').update(source).digest('hex');
};

const sendSseEvent = (res, payload) => {
  if (!res || res.writableEnded) return;
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
};

/**
 * Real-Time Deep Medical Report Analyzer
 * Supports text-extracted PDFs, scanned PDFs, JPG/PNG images, and optional SSE progress streaming.
 */
const handleAnalyzeReport = async (req, res) => {
  const rawDocText = req.body.documentText || req.body.reportText || req.body.text || '';
  const documentText = typeof rawDocText === 'string' ? rawDocText : '';
  const fileBase64 = typeof req.body.fileBase64 === 'string' ? req.body.fileBase64 : '';
  const mimeType = typeof req.body.mimeType === 'string' ? req.body.mimeType : '';
  const fileName = String(req.body.fileName || req.body.reportType || 'Medical_Report.pdf').trim();
  const fileType = String(req.body.fileType || mimeType || '').trim();
  const fileSize = String(req.body.fileSize || '').trim();
  const patientName = req.user?.name || req.body.patientName || 'Patient';
  const patientId = req.user ? String(req.user._id || req.user.id) : null;
  const wantsStream = req.body?.stream === true || String(req.headers.accept || '').includes('text/event-stream');
  const uploadedAt = new Date();

  if (!documentText.trim() && !fileBase64.trim()) {
    return res.status(400).json({
      isValidReport: false,
      processingStatus: 'ANALYSIS_FAILED',
      errorCode: 'EMPTY_EXTRACTION',
      retryable: false,
      error: 'Please upload a valid PDF, JPG, or PNG medical report containing readable content.'
    });
  }

  if (documentText.length > 50000) {
    return res.status(400).json({
      isValidReport: false,
      processingStatus: 'ANALYSIS_FAILED',
      errorCode: 'PAYLOAD_TOO_LARGE',
      retryable: false,
      error: 'Document text exceeds maximum size limit of 50,000 characters.'
    });
  }

  const fileHash = computeCanonicalReportHash({ documentText, fileBase64, fileName });
  const usageUserId = resolveUsageUserId(req);

  // 1. Enforce Daily Report Analysis Limit (3 reports/user/day, resets at 12:00 AM IST)
  const hashInput = documentText.trim() || fileHash;
  let reportReservation;
  try {
    reportReservation = await checkAndReserveReportAnalysis(usageUserId, hashInput);
  } catch (dbErr) {
    console.error('[AI Report Usage Check DB Error]:', dbErr.message);
    return res.status(dbErr.statusCode || 503).json({
      isValidReport: false,
      processingStatus: 'ANALYSIS_FAILED',
      errorCode: dbErr.code || 'DATABASE_UNAVAILABLE',
      retryable: true,
      error: 'Database service is temporarily unavailable. Please retry in a moment.'
    });
  }
  if (!reportReservation.allowed) {
    const limitPayload = {
      isValidReport: false,
      processingStatus: 'ANALYSIS_FAILED',
      error: reportReservation.message,
      errorCode: 'DAILY_REPORT_LIMIT_EXCEEDED',
      dailyLimitReached: true,
      retryable: false,
      limit: reportReservation.limit,
      used: reportReservation.used,
      remaining: 0,
      resetAt: reportReservation.resetAt,
      formattedReset: reportReservation.formattedReset,
      dailyUsage: await getFullUsageSummary(usageUserId).catch(() => null)
    };
    return res.status(429).json(limitPayload);
  }

  if (wantsStream) {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    if (typeof res.flushHeaders === 'function') res.flushHeaders();
  }

  const emitProgress = (stage, progress, message) => {
    if (wantsStream) {
      sendSseEvent(res, { type: 'progress', stage, progress, message });
    }
  };

  let reservationReleased = false;
  const releaseReservationSafe = async () => {
    if (reservationReleased || reportReservation.isDuplicate) return;
    reservationReleased = true;
    await releaseReportAnalysisReservation(usageUserId, reportReservation.hash).catch(() => {});
  };

  try {
    const analysisResult = await analyzeReportWithAI({
      documentText,
      fileBase64,
      mimeType,
      fileName,
      patientName,
      onProgress: emitProgress
    });

    const aiFailed =
      analysisResult.isValidReport === false ||
      analysisResult.processingStatus === 'ANALYSIS_FAILED' ||
      analysisResult.aiStatus === 'AI_TEMPORARILY_UNAVAILABLE' ||
      analysisResult.aiStatus === 'AI_ERROR';

    if (aiFailed) {
      await releaseReservationSafe();
      const updatedDailyUsage = await getFullUsageSummary(usageUserId).catch(() => null);
      const failurePayload = {
        ...analysisResult,
        processingStatus: 'ANALYSIS_FAILED',
        dailyUsage: updatedDailyUsage,
        savedToVault: false,
        uploadedAt: uploadedAt.toISOString()
      };

      if (wantsStream) {
        sendSseEvent(res, {
          type: 'error',
          error: analysisResult.invalidReason || analysisResult.summary || 'Report analysis failed.',
          errorCode: analysisResult.errorCode || 'ANALYSIS_FAILED',
          retryable: analysisResult.retryable !== false,
          result: failurePayload
        });
        return res.end();
      }
      return res.status(200).json(failurePayload);
    }

    // Record actual token metrics and model used
    recordServiceMetrics(usageUserId, 'REPORT_ANALYZER', {
      inputTokens: analysisResult.metadata?.inputTokens || analysisResult.inputTokens || 0,
      outputTokens: analysisResult.metadata?.outputTokens || analysisResult.outputTokens || 0,
      exactRecorded: Boolean(analysisResult.metadata?.inputTokens || analysisResult.exactRecorded),
      modelUsed: analysisResult.metadata?.modelUsed || analysisResult.modelUsed || 'gemini-3.5-flash-lite'
    }).catch(() => {});

    // Auto-save to Report Vault (MongoDB Atlas or configured persistence store)
    let savedReport = null;
    if (patientId && analysisResult.isValidReport) {
      emitProgress('SAVING_REPORT', 92, 'Saving verified results to your Report Vault...');
      try {
        const completedAt = new Date();
        savedReport = await MongoDb.medicalReports.create({
          patientId,
          patientName,
          fileName,
          fileSize,
          fileType,
          fileHash,
          documentReference: fileName,
          processingStatus: 'ANALYSIS_COMPLETED',
          uploadedAt,
          completedAt,
          reportTitle: analysisResult.reportTitle,
          reportDate: analysisResult.reportDate || '',
          healthScore: analysisResult.healthScore,
          scoreStatus: analysisResult.scoreStatus,
          scoreFormula: analysisResult.scoreFormula,
          scoreMethodology: analysisResult.scoreMethodology,
          dataCompleteness: analysisResult.dataCompleteness,
          summaryCounts: analysisResult.summaryCounts,
          summary: analysisResult.summary,
          parameters: analysisResult.parameters || [],
          normalFindings: analysisResult.normalFindings || [],
          abnormalFindings: analysisResult.abnormalFindings || [],
          attentionParameters: analysisResult.attentionParameters || [],
          unverifiedParameters: analysisResult.needsReview || [],
          withinRange: analysisResult.withinRange || [],
          aboveRange: analysisResult.aboveRange || [],
          belowRange: analysisResult.belowRange || [],
          verifiedResults: analysisResult.verifiedResults || [],
          metadata: analysisResult.metadata || {},
          possibleFactors: analysisResult.possibleFactors || [],
          questionsForDoctor: analysisResult.questionsForDoctor || [],
          lifestyleRecommendations: analysisResult.lifestyleRecommendations || [],
          disclaimer: analysisResult.disclaimer,
          extractionStatus: analysisResult.extractionStatus,
          aiStatus: analysisResult.aiStatus
        });
      } catch (saveErr) {
        console.error('[AI Report Auto-Persist Error]:', saveErr.message);
        await releaseReservationSafe();
        const updatedDailyUsage = await getFullUsageSummary(usageUserId).catch(() => null);
        const dbErrorPayload = {
          ...analysisResult,
          processingStatus: 'ANALYSIS_FAILED',
          errorCode: 'DATABASE_SAVE_FAILED',
          retryable: true,
          savedToVault: false,
          error: 'Report analysis finished, but saving to MongoDB Report Vault failed. Please retry.',
          dailyUsage: updatedDailyUsage
        };
        if (wantsStream) {
          sendSseEvent(res, {
            type: 'error',
            error: dbErrorPayload.error,
            errorCode: 'DATABASE_SAVE_FAILED',
            retryable: true,
            result: dbErrorPayload
          });
          return res.end();
        }
        return res.status(500).json(dbErrorPayload);
      }
    }

    const updatedDailyUsage = await getFullUsageSummary(usageUserId).catch(() => null);
    const completedPayload = {
      ...analysisResult,
      processingStatus: 'ANALYSIS_COMPLETED',
      reportId: savedReport ? String(savedReport._id) : `rep_${Date.now()}`,
      fileHash,
      savedToVault: Boolean(savedReport),
      uploadedAt: uploadedAt.toISOString(),
      completedAt: new Date().toISOString(),
      dailyUsage: updatedDailyUsage
    };

    emitProgress('ANALYSIS_COMPLETED', 100, 'Analysis completed and synced with Report Vault.');

    if (wantsStream) {
      sendSseEvent(res, { type: 'complete', result: completedPayload });
      return res.end();
    }

    return res.json(completedPayload);
  } catch (err) {
    console.error('[AI Report Analyzer Controller Error]', err.message);
    await releaseReservationSafe();
    const updatedDailyUsage = await getFullUsageSummary(usageUserId).catch(() => null);
    if (wantsStream) {
      sendSseEvent(res, {
        type: 'error',
        error: 'Failed to analyze report using AI engine. Please try again.',
        errorCode: 'AI_TEMPORARILY_UNAVAILABLE',
        retryable: true,
        result: {
          isValidReport: false,
          processingStatus: 'ANALYSIS_FAILED',
          errorCode: 'AI_TEMPORARILY_UNAVAILABLE',
          retryable: true,
          dailyUsage: updatedDailyUsage
        }
      });
      return res.end();
    }
    return res.status(500).json({
      isValidReport: false,
      processingStatus: 'ANALYSIS_FAILED',
      errorCode: 'AI_TEMPORARILY_UNAVAILABLE',
      retryable: true,
      error: 'Failed to analyze report using AI engine',
      dailyUsage: updatedDailyUsage
    });
  }
};

/**
 * Save Analyzed Medical Report to MongoDB Atlas
 */
const saveMedicalReport = async (req, res) => {
  try {
    const patientId = String(req.user._id || req.user.id);
    const patientName = req.user.name || 'Patient';
    const {
      id,
      reportId,
      fileName,
      fileSize,
      fileType,
      fileHash,
      documentReference,
      processingStatus,
      uploadedAt,
      completedAt,
      reportTitle,
      reportDate,
      healthScore,
      scoreStatus,
      scoreFormula,
      scoreMethodology,
      dataCompleteness,
      summaryCounts,
      summary,
      parameters,
      normalFindings,
      abnormalFindings,
      attentionParameters,
      unverifiedParameters,
      withinRange,
      aboveRange,
      belowRange,
      verifiedResults,
      metadata,
      extractionStatus,
      aiStatus,
      possibleFactors,
      questionsForDoctor,
      lifestyleRecommendations,
      disclaimer
    } = req.body;

    const resolvedParams = Array.isArray(parameters) ? parameters : [];
    const docData = {
      _id: String(reportId || id || `rep_${Date.now()}`),
      patientId,
      patientName,
      fileName: fileName || 'Medical_Report.pdf',
      fileSize: fileSize || '',
      fileType: fileType || '',
      fileHash: fileHash || '',
      documentReference: documentReference || fileName || '',
      processingStatus: processingStatus || 'ANALYSIS_COMPLETED',
      uploadedAt: uploadedAt ? new Date(uploadedAt) : new Date(),
      completedAt: completedAt ? new Date(completedAt) : new Date(),
      reportTitle: reportTitle || fileName || 'Clinical Lab Report',
      reportDate: reportDate || '',
      healthScore: typeof healthScore === 'number' ? healthScore : null,
      scoreStatus: scoreStatus || 'Requires Attention',
      scoreFormula: scoreFormula || '',
      scoreMethodology: scoreMethodology || '',
      dataCompleteness: dataCompleteness || { analyzed: 0, expected: 8, percentage: 0, statusText: '' },
      summaryCounts: summaryCounts || { total: 0, inRange: 0, aboveRange: 0, belowRange: 0, needsReview: 0, verifiedCount: 0 },
      summary: summary || '',
      parameters: resolvedParams,
      normalFindings: Array.isArray(normalFindings) ? normalFindings : [],
      abnormalFindings: Array.isArray(abnormalFindings) ? abnormalFindings : [],
      attentionParameters: Array.isArray(attentionParameters) ? attentionParameters : [],
      unverifiedParameters: Array.isArray(unverifiedParameters) ? unverifiedParameters : [],
      withinRange: Array.isArray(withinRange) ? withinRange : [],
      aboveRange: Array.isArray(aboveRange) ? aboveRange : [],
      belowRange: Array.isArray(belowRange) ? belowRange : [],
      verifiedResults: Array.isArray(verifiedResults) ? verifiedResults : [],
      metadata: metadata || {},
      possibleFactors: Array.isArray(possibleFactors) ? possibleFactors : [],
      questionsForDoctor: Array.isArray(questionsForDoctor) ? questionsForDoctor : [],
      lifestyleRecommendations: Array.isArray(lifestyleRecommendations) ? lifestyleRecommendations : [],
      disclaimer: disclaimer || 'Educational healthcare information only.',
      extractionStatus: extractionStatus || (resolvedParams.length > 0 ? 'REPORT_INTERPRETATION_COMPLETE' : 'EXTRACTION_ATTEMPTED'),
      aiStatus: aiStatus || (config.reportAi.isConfigured() ? 'AI_SUCCESS' : 'AI_NOT_CONFIGURED')
    };

    if (docData._id) {
      const existing = await MongoDb.medicalReports.findById(docData._id);
      if (existing && existing.patientId && String(existing.patientId) !== patientId) {
        return res.status(403).json({
          success: false,
          error: "Access denied: You cannot overwrite another patient's medical report.",
          errorCode: 'REPORT_OVERWRITE_FORBIDDEN'
        });
      }
    }

    const saved = await MongoDb.medicalReports.create(docData);
    return res.status(201).json({
      success: true,
      message: 'Medical report saved successfully',
      report: saved
    });
  } catch (error) {
    console.error('[AI Controller Save Report Error]:', error.message);
    if (error.message === 'Unauthorized report update') {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You cannot overwrite another patient\'s medical report.'
      });
    }
    if (error.code === 'DATABASE_UNAVAILABLE') {
      return res.status(503).json({
        success: false,
        errorCode: 'DATABASE_UNAVAILABLE',
        error: 'Database service unavailable. Please retry in a moment.'
      });
    }
    return res.status(500).json({ success: false, error: 'Failed to save medical report to database' });
  }
};

/**
 * Get Medical Reports with Strict Patient / Doctor Role Authorization
 */
const getMedicalReports = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const role = req.user.role || 'PATIENT';

    let filter = {};
    if (role === 'DOCTOR') {
      // Doctors can only view reports explicitly shared with them
      filter = { 'sharedWithDoctors.doctorId': userId };
    } else {
      // Patients can only view their own reports
      filter = { patientId: userId };
    }

    const reports = await MongoDb.medicalReports.find(filter);
    return res.json({
      success: true,
      count: reports.length,
      reports
    });
  } catch (error) {
    console.error('[AI Controller Get Reports Error]:', error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      errorCode: error.code || 'REPORT_FETCH_FAILED',
      error: error.code === 'DATABASE_UNAVAILABLE' ? 'Database service unavailable' : 'Failed to fetch medical reports'
    });
  }
};

/**
 * Get Specific Medical Report by ID with Ownership & Doctor Authorization Check
 */
const getMedicalReportById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = String(req.user._id || req.user.id);
    const role = req.user.role || 'PATIENT';

    const report = await MongoDb.medicalReports.findById(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'Medical report not found' });
    }

    // Authorization: Patient owns it OR Doctor was explicitly shared it
    const isOwner = String(report.patientId) === userId;
    const isSharedDoctor = role === 'DOCTOR' && Array.isArray(report.sharedWithDoctors) &&
      report.sharedWithDoctors.some(d => String(d.doctorId) === userId);

    if (!isOwner && !isSharedDoctor) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You are not authorized to view this medical report.'
      });
    }

    return res.json({ success: true, report });
  } catch (error) {
    console.error('[AI Controller Get Report By ID Error]:', error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      errorCode: error.code || 'REPORT_FETCH_FAILED',
      error: error.code === 'DATABASE_UNAVAILABLE' ? 'Database service unavailable' : 'Failed to fetch medical report'
    });
  }
};

/**
 * Share Medical Report with a Doctor
 */
const shareMedicalReport = async (req, res) => {
  try {
    const { id } = req.params;
    const patientId = String(req.user._id || req.user.id);
    const { doctorId, doctorName } = req.body;

    if (!doctorId) {
      return res.status(400).json({ success: false, error: 'Doctor ID is required for sharing' });
    }

    const report = await MongoDb.medicalReports.findById(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'Medical report not found' });
    }

    if (String(report.patientId) !== patientId) {
      return res.status(403).json({ success: false, error: 'You can only share your own medical reports' });
    }

    const docUser = await MongoDb.users.findById(doctorId);
    const resolvedDocName = docUser ? docUser.name : (doctorName || 'Doctor');

    const updated = await MongoDb.medicalReports.shareWithDoctor(id, patientId, {
      doctorId: String(doctorId),
      doctorName: resolvedDocName
    });
    return res.json({
      success: true,
      message: `Medical report shared successfully with ${resolvedDocName}`,
      report: updated
    });
  } catch (error) {
    console.error('[AI Controller Share Report Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to share medical report' });
  }
};

/**
 * Revoke Doctor Access to a Shared Medical Report
 */
const revokeMedicalReportShare = async (req, res) => {
  try {
    const { id, doctorId } = req.params;
    const patientId = String(req.user._id || req.user.id);
    const targetDoctorId = doctorId || req.body?.doctorId;
    if (!targetDoctorId) {
      return res.status(400).json({ success: false, error: 'Doctor ID is required' });
    }
    const report = await MongoDb.medicalReports.findById(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'Medical report not found' });
    }
    if (String(report.patientId) !== patientId) {
      return res.status(403).json({ success: false, error: 'You can only manage sharing for your own medical reports' });
    }
    const updated = await MongoDb.medicalReports.revokeDoctorAccess(id, patientId, String(targetDoctorId));
    return res.json({ success: true, message: 'Doctor access revoked for this report', report: updated });
  } catch (error) {
    console.error('[AI Controller Revoke Share Error]:', error);
    return res.status(500).json({ success: false, error: 'Failed to revoke report access' });
  }
};

/**
 * Delete Medical Report by ID with Strict Patient Ownership Verification
 */
const deleteMedicalReport = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = String(req.user._id || req.user.id);

    if (!id) {
      return res.status(400).json({ success: false, error: 'Report ID is required' });
    }

    const report = await MongoDb.medicalReports.findById(id);
    if (!report) {
      return res.status(404).json({ success: false, error: 'Medical report not found' });
    }

    // Security Verification: Only the owning patient can delete their report
    if (String(report.patientId) !== userId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied: You are not authorized to delete this medical report.'
      });
    }

    const deleted = await MongoDb.medicalReports.deleteById(id, userId);
    if (!deleted) {
      return res.status(500).json({ success: false, error: 'Failed to delete medical report' });
    }

    return res.json({
      success: true,
      message: 'Medical report deleted successfully',
      deletedReportId: id
    });
  } catch (error) {
    console.error('[AI Controller Delete Report Error]:', error.message);
    return res.status(error.statusCode || 500).json({
      success: false,
      errorCode: error.code || 'REPORT_DELETE_FAILED',
      error: error.code === 'DATABASE_UNAVAILABLE' ? 'Database service unavailable' : 'Failed to delete medical report'
    });
  }
};

/**
 * Get User Daily AI Usage, Token Metrics & Subscription Status
 * Returns granular IST-aligned daily limits for Report Analysis, Chatbot, and Report Chat
 */
const getUserUsageStats = async (req, res) => {
  try {
    const userId = resolveUsageUserId(req);
    const legacyUsage = getUserUsage(userId);
    const dailySummary = await getFullUsageSummary(userId);

    res.json({
      ...dailySummary,
      // Legacy backward-compatibility fields
      tokensUsedThisPeriod: legacyUsage.tokensUsedThisPeriod,
      maxTokens: FREE_TIER_TOKEN_LIMIT,
      subscriptionStatus: legacyUsage.subscriptionStatus,
      periodResetDate: legacyUsage.periodResetDate
    });
  } catch (error) {
    console.error('[AI Controller Get Usage Stats Error]:', error.message);
    res.status(error.statusCode || 500).json({
      errorCode: error.code || 'USAGE_FETCH_FAILED',
      error: error.code === 'DATABASE_UNAVAILABLE' ? 'Database service unavailable' : 'Failed to retrieve AI usage statistics'
    });
  }
};

/**
 * Upgrade to Pro Subscription
 */
const upgradeUserPro = (req, res) => {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required to upgrade account' });
  }
  const userId = String(req.user._id || req.user.id);
  const usage = upgradeSubscription(userId);
  res.json({
    success: true,
    message: 'Upgraded to JIVEXA Pro successfully! Unlimited AI Health Assistant access unlocked.',
    usage
  });
};

/**
 * Get Admin AI Metrics & System Logs
 */
const getAdminAiMetrics = (req, res) => {
  res.json({
    metrics: aiMetrics,
    serverTime: new Date().toISOString()
  });
};

/**
 * Persistent Conversation History Handlers
 */
const getConversations = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const list = await MongoDb.conversations.find({ userId });
    return res.json({
      success: true,
      count: list.length,
      conversations: list
    });
  } catch (error) {
    console.error('[AI Controller Get Conversations Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to fetch conversations' });
  }
};

const getConversationById = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = String(req.user._id || req.user.id);
    const conv = await MongoDb.conversations.findOne({ _id: String(id), userId });
    if (!conv) {
      return res.status(404).json({ success: false, error: 'Conversation not found' });
    }
    return res.json({ success: true, conversation: conv });
  } catch (error) {
    console.error('[AI Controller Get Conversation By ID Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to fetch conversation' });
  }
};

const saveConversation = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const { id, title, messages } = req.body;

    if (!id || !Array.isArray(messages)) {
      return res.status(400).json({ success: false, error: 'Conversation ID and messages array are required' });
    }

    const conv = await MongoDb.conversations.upsert(id, userId, {
      title: title || 'New Conversation',
      messages
    });

    const fromTitle = extractNameFromText(title);
    if (fromTitle) {
      await User.findByIdAndUpdate(userId, { name: fromTitle }).catch(() => {});
    } else if (Array.isArray(messages)) {
      for (const m of messages) {
        if (m && m.sender === 'user' && m.text) {
          const fromMsg = extractNameFromText(m.text);
          if (fromMsg) {
            await User.findByIdAndUpdate(userId, { name: fromMsg }).catch(() => {});
            break;
          }
        }
      }
    }

    return res.json({
      success: true,
      conversation: conv.toJSON ? conv.toJSON() : conv
    });
  } catch (error) {
    if (error.message === 'Unauthorized conversation update') {
      return res.status(403).json({ success: false, error: 'Access denied: You cannot modify another user conversation.' });
    }
    console.error('[AI Controller Save Conversation Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to save conversation' });
  }
};

const deleteConversation = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = String(req.user._id || req.user.id);
    const deleted = await MongoDb.conversations.deleteById(id, userId);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Conversation not found or not owned by user' });
    }
    return res.json({ success: true, message: 'Conversation deleted successfully' });
  } catch (error) {
    console.error('[AI Controller Delete Conversation Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to delete conversation' });
  }
};

const clearAllConversations = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const result = await MongoDb.conversations.deleteMany({ userId });
    return res.json({
      success: true,
      message: 'All chat history cleared successfully',
      deletedCount: result.deletedCount || 0
    });
  } catch (error) {
    console.error('[AI Controller Clear History Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to clear chat history' });
  }
};

module.exports = {
  handleChatRequest,
  handleReportChatRequest,
  handleAnalyzeReport,
  saveMedicalReport,
  getMedicalReports,
  getMedicalReportById,
  shareMedicalReport,
  revokeMedicalReportShare,
  deleteMedicalReport,
  getUserUsageStats,
  upgradeUserPro,
  getAdminAiMetrics,
  getConversations,
  getConversationById,
  saveConversation,
  deleteConversation,
  clearAllConversations,
  extractNameFromText
};
