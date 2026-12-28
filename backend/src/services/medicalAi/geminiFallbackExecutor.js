/**
 * JIVEXA Health AI - Production Gemini Quota Fallback Executor
 *
 * Provides a shared, bounded fallback mechanism across Health AI Chatbot,
 * AI Report Analyzer, and Report Assistant Chatbot:
 * - Always executes with the primary configured model first (default: gemini-2.5-flash)
 * - Switches at most once to the fallback model (gemini-3.5-flash-lite) ONLY on
 *   genuine quota / rate-limit errors (HTTP 429, RESOURCE_EXHAUSTED, quota exceeded)
 * - Never triggers model fallback on auth (401/403), bad requests (400),
 *   invalid parameters, or unrelated 5xx/network errors
 * - Sanitizes logs so API keys, tokens, and patient data are never exposed
 */

const PRIMARY_GEMINI_MODEL = 'gemini-2.5-flash';
const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const REPORT_PRIMARY_MODEL = 'gemini-3.5-flash-lite';
const REPORT_FALLBACK_MODEL = 'gemini-3.1-flash-lite';
const FRIENDLY_AI_UNAVAILABLE_MESSAGE =
  "We're experiencing a temporary issue with our AI service. Please try again in a little while.";

// Sanitized in-memory telemetry for Admin AI Monitoring (never exposes API keys or patient PII)
const fallbackTelemetry = {
  totalExecutions: 0,
  primarySuccesses: 0,
  fallbackActivations: 0,
  fallbackSuccesses: 0,
  quotaErrors: 0,
  nonQuotaErrors: 0,
  lastModelUsed: PRIMARY_GEMINI_MODEL,
  lastFallbackAt: null,
  lastQuotaErrorAt: null,
  recentLatencyMs: [],
  recentErrors: []
};

const recordLatencySample = (ms) => {
  if (!Number.isFinite(ms) || ms < 0) return;
  fallbackTelemetry.recentLatencyMs.push(Math.round(ms));
  if (fallbackTelemetry.recentLatencyMs.length > 50) {
    fallbackTelemetry.recentLatencyMs.shift();
  }
};

const recordTelemetryError = (feature, model, category, err) => {
  fallbackTelemetry.recentErrors.unshift({
    timestamp: new Date().toISOString(),
    feature,
    model,
    category,
    message: sanitizeApiErrorMessage(err).slice(0, 180)
  });
  if (fallbackTelemetry.recentErrors.length > 25) {
    fallbackTelemetry.recentErrors.pop();
  }
};

const getGeminiFallbackTelemetry = () => {
  const samples = fallbackTelemetry.recentLatencyMs;
  const avgLatencyMs = samples.length > 0
    ? Math.round(samples.reduce((sum, v) => sum + v, 0) / samples.length)
    : 0;
  return {
    primaryModel: PRIMARY_GEMINI_MODEL,
    fallbackModel: FALLBACK_GEMINI_MODEL,
    totalExecutions: fallbackTelemetry.totalExecutions,
    primarySuccesses: fallbackTelemetry.primarySuccesses,
    fallbackActivations: fallbackTelemetry.fallbackActivations,
    fallbackSuccesses: fallbackTelemetry.fallbackSuccesses,
    quotaErrors: fallbackTelemetry.quotaErrors,
    nonQuotaErrors: fallbackTelemetry.nonQuotaErrors,
    lastModelUsed: fallbackTelemetry.lastModelUsed,
    lastFallbackAt: fallbackTelemetry.lastFallbackAt,
    lastQuotaErrorAt: fallbackTelemetry.lastQuotaErrorAt,
    avgLatencyMs,
    recentErrors: [...fallbackTelemetry.recentErrors]
  };
};

/**
 * Masks API keys, tokens, and URL query credentials before logging.
 */
const sanitizeApiErrorMessage = (err) => {
  const raw = typeof err === 'string' ? err : String(err?.message || '');
  return raw
    .replace(/key=[^&\s]+/gi, 'key=***')
    .replace(/AIza[0-9A-Za-z_-]+/gi, '***')
    .replace(/AQ\.[0-9A-Za-z_-]+/gi, '***')
    .replace(/Bearer\s+[^\s]+/gi, 'Bearer ***');
};

/**
 * Extracts HTTP status code from Google SDK / Fetch error objects or error message strings.
 */
const extractErrorStatus = (err) => {
  if (!err) return null;
  const direct = err.status || err.statusCode;
  if (typeof direct === 'number') return direct;
  const msg = String(err.message || '');
  const match = msg.match(/\[(\d{3})(?:\s|\])/);
  return match?.[1] ? parseInt(match[1], 10) : null;
};

/**
 * Strict classifier for genuine quota / rate-limit errors eligible for fallback model switch.
 * Explicitly excludes auth (401/403), malformed requests (400), not-found (404), and 5xx server errors.
 */
const isQuotaOrRateLimitError = (err) => {
  if (!err) return false;
  const status = extractErrorStatus(err);
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.code || '').toUpperCase();

  // Never fallback on authentication, permission, malformed request, or missing endpoint errors
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied') ||
    msg.includes('access_token_type_unsupported') ||
    msg.includes('invalid_argument') ||
    msg.includes('not configured') ||
    code === 'AI_NOT_CONFIGURED' ||
    code === 'AI_INVALID_KEY'
  ) {
    return false;
  }

  // Never fallback on unrelated 5xx server / network errors
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    return false;
  }

  if (code === 'AI_QUOTA_EXCEEDED' || status === 429) {
    return true;
  }

  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('resource has been exhausted') ||
    msg.includes('too many requests') ||
    msg.includes('quota exceeded') ||
    msg.includes('quotafailure') ||
    msg.includes('free_tier_requests') ||
    msg.includes('rate limit') ||
    msg.includes('ratelimit')
  );
};

/**
 * Classifies transient network/5xx errors that may retry briefly on the SAME model only.
 */
const isTransientSameModelError = (err) => {
  if (!err || isQuotaOrRateLimitError(err)) return false;
  const status = extractErrorStatus(err);
  const msg = String(err.message || '').toLowerCase();

  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    status === 404 ||
    msg.includes('api key') ||
    msg.includes('permission_denied') ||
    msg.includes('invalid_argument') ||
    msg.includes('not configured')
  ) {
    return false;
  }

  return (
    status === 502 ||
    status === 503 ||
    status === 504 ||
    msg.includes('502') ||
    msg.includes('503') ||
    msg.includes('504') ||
    msg.includes('timed out') ||
    msg.includes('timeout') ||
    msg.includes('fetch failed') ||
    msg.includes('econnreset') ||
    msg.includes('etimedout') ||
    msg.includes('socket hang up') ||
    msg.includes('unavailable') ||
    msg.includes('empty stream')
  );
};

/**
 * Builds the bounded execution sequence:
 * Primary model first, and at most one fallback model (gemini-3.5-flash-lite).
 */
const resolveFallbackModels = (configuredPrimaryModel) => {
  const primary = String(configuredPrimaryModel || PRIMARY_GEMINI_MODEL).trim() || PRIMARY_GEMINI_MODEL;
  if (primary === FALLBACK_GEMINI_MODEL) {
    return [primary];
  }
  return [primary, FALLBACK_GEMINI_MODEL];
};

const normalizeReportModel = (modelName) => {
  const raw = String(modelName || '').trim();
  if (!raw || /^gemini-(?:1\.5|2\.0|2\.5)-flash$/i.test(raw)) {
    return REPORT_PRIMARY_MODEL;
  }
  return raw;
};

const resolveReportFallbackModels = (configuredPrimaryModel, configuredFallbackModel = REPORT_FALLBACK_MODEL) => {
  const primary = normalizeReportModel(configuredPrimaryModel || REPORT_PRIMARY_MODEL);
  const fallback = String(configuredFallbackModel || REPORT_FALLBACK_MODEL).trim() || REPORT_FALLBACK_MODEL;
  const chain = [primary];
  if (!chain.includes(fallback)) chain.push(fallback);
  if (!chain.includes(REPORT_PRIMARY_MODEL)) chain.push(REPORT_PRIMARY_MODEL);
  return chain;
};

const isReportFallbackEligibleError = (err) => {
  if (!err) return false;
  if (isQuotaOrRateLimitError(err)) return true;

  const status = extractErrorStatus(err);
  const msg = String(err.message || '').toLowerCase();
  const code = String(err.code || '').toUpperCase();

  // Never fallback on auth / invalid key / bad request input
  if (
    status === 400 ||
    status === 401 ||
    status === 403 ||
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('permission_denied') ||
    code === 'AI_NOT_CONFIGURED' ||
    code === 'AI_INVALID_KEY'
  ) {
    return false;
  }

  return (
    status === 404 ||
    status === 503 ||
    status === 504 ||
    code === 'INVALID_AI_RESPONSE' ||
    msg.includes('high demand') ||
    msg.includes('not found') ||
    msg.includes('not supported') ||
    msg.includes('invalid json') ||
    msg.includes('timed out')
  );
};

/**
 * Executes an AI model request with bounded same-model transient retries and
 * at most ONE silent quota fallback from primary model to gemini-3.5-flash-lite.
 */
const executeWithGeminiQuotaFallback = async ({
  feature = 'gemini_service',
  configuredPrimaryModel = PRIMARY_GEMINI_MODEL,
  executeAttempt,
  hasEmittedChunks = () => false,
  maxTransientRetries = 2
}) => {
  if (typeof executeAttempt !== 'function') {
    throw new Error('executeAttempt callback is required');
  }

  const modelsToTry = resolveFallbackModels(configuredPrimaryModel);
  const primaryModel = modelsToTry[0];
  let lastError = null;
  fallbackTelemetry.totalExecutions++;
  const execStart = Date.now();

  for (let modelIdx = 0; modelIdx < modelsToTry.length; modelIdx++) {
    const activeModel = modelsToTry[modelIdx];
    const isFallbackAttempt = modelIdx > 0;

    for (let retry = 0; retry <= maxTransientRetries; retry++) {
      try {
        if (retry > 0) {
          await new Promise((r) => setTimeout(r, retry * 350));
        }

        const result = await executeAttempt(activeModel, {
          isFallbackAttempt,
          retryAttempt: retry
        });

        recordLatencySample(Date.now() - execStart);
        fallbackTelemetry.lastModelUsed = activeModel;
        if (isFallbackAttempt) {
          fallbackTelemetry.fallbackSuccesses++;
          console.info(
            `[JIVEXA Gemini Fallback] feature=${feature} primaryModel=${primaryModel} usedModel=${activeModel} fallbackUsed=true status=success`
          );
        } else {
          fallbackTelemetry.primarySuccesses++;
        }

        return {
          result,
          modelUsed: activeModel,
          primaryModel,
          fallbackUsed: isFallbackAttempt,
          fallbackReason: isFallbackAttempt ? 'QUOTA_OR_RATE_LIMIT' : null,
          metadata: {
            modelUsed: activeModel,
            primaryModel,
            fallbackUsed: isFallbackAttempt,
            fallbackReason: isFallbackAttempt ? 'QUOTA_OR_RATE_LIMIT' : null
          }
        };
      } catch (err) {
        lastError = err;

        // Never retry or fallback once partial response chunks were already emitted to SSE client
        if (hasEmittedChunks()) {
          break;
        }

        // Only retry transient network/5xx errors on the same model
        if (isTransientSameModelError(err) && retry < maxTransientRetries) {
          console.warn(
            `[JIVEXA Gemini Retry] feature=${feature} model=${activeModel} attempt=${retry + 1}/${maxTransientRetries + 1} err=${sanitizeApiErrorMessage(err)}`
          );
          continue;
        }

        break;
      }
    }

    // Decide whether we are allowed to execute the single fallback attempt
    const canSwitchToFallback =
      !isFallbackAttempt &&
      modelsToTry.length > 1 &&
      !hasEmittedChunks() &&
      isQuotaOrRateLimitError(lastError);

    if (canSwitchToFallback) {
      const nextFallbackModel = modelsToTry[1];
      const errStatus = extractErrorStatus(lastError) || 429;
      fallbackTelemetry.quotaErrors++;
      fallbackTelemetry.fallbackActivations++;
      fallbackTelemetry.lastFallbackAt = new Date().toISOString();
      fallbackTelemetry.lastQuotaErrorAt = fallbackTelemetry.lastFallbackAt;
      recordTelemetryError(feature, activeModel, 'QUOTA_OR_RATE_LIMIT', lastError);
      console.warn(
        `[JIVEXA Gemini Fallback] feature=${feature} primaryModel=${primaryModel} errorCategory=QUOTA_OR_RATE_LIMIT status=${errStatus} action=switching_to_fallback fallbackModel=${nextFallbackModel}`
      );
      continue;
    }

    // Do not fall back for auth errors, bad requests, unrelated server errors, or already exhausted fallback
    if (isFallbackAttempt && isQuotaOrRateLimitError(lastError)) {
      fallbackTelemetry.quotaErrors++;
      fallbackTelemetry.lastQuotaErrorAt = new Date().toISOString();
      recordTelemetryError(feature, activeModel, 'ALL_MODELS_QUOTA_EXHAUSTED', lastError);
      console.error(
        `[JIVEXA Gemini Fallback] feature=${feature} primaryModel=${primaryModel} fallbackModel=${activeModel} status=all_models_exhausted errorCategory=QUOTA_OR_RATE_LIMIT`
      );
    } else if (lastError) {
      fallbackTelemetry.nonQuotaErrors++;
      recordTelemetryError(feature, activeModel, 'API_OR_NETWORK_ERROR', lastError);
    }
    break;
  }

  throw lastError || new Error('Gemini execution failed');
};

const executeReportWithGeminiFallback = async ({
  feature = 'report_analyzer',
  configuredPrimaryModel = REPORT_PRIMARY_MODEL,
  configuredFallbackModel = REPORT_FALLBACK_MODEL,
  executeAttempt,
  maxTransientRetries = 1
}) => {
  if (typeof executeAttempt !== 'function') {
    throw new Error('executeAttempt callback is required');
  }

  const modelsToTry = resolveReportFallbackModels(configuredPrimaryModel, configuredFallbackModel);
  const primaryModel = modelsToTry[0];
  let lastError = null;
  fallbackTelemetry.totalExecutions++;
  const execStart = Date.now();

  for (let modelIdx = 0; modelIdx < modelsToTry.length; modelIdx++) {
    const activeModel = modelsToTry[modelIdx];
    const isFallbackAttempt = modelIdx > 0;

    for (let retry = 0; retry <= maxTransientRetries; retry++) {
      try {
        if (retry > 0) {
          await new Promise((r) => setTimeout(r, retry * 400));
        }

        const result = await executeAttempt(activeModel, {
          isFallbackAttempt,
          retryAttempt: retry
        });

        recordLatencySample(Date.now() - execStart);
        fallbackTelemetry.lastModelUsed = activeModel;
        if (isFallbackAttempt) {
          fallbackTelemetry.fallbackSuccesses++;
          console.info(
            `[JIVEXA Gemini Fallback] feature=${feature} primaryModel=${primaryModel} usedModel=${activeModel} fallbackUsed=true status=success`
          );
        } else {
          fallbackTelemetry.primarySuccesses++;
        }

        return {
          result,
          modelUsed: activeModel,
          primaryModel,
          fallbackUsed: isFallbackAttempt,
          fallbackReason: isFallbackAttempt ? (extractErrorStatus(lastError) === 429 ? 'QUOTA_OR_RATE_LIMIT' : 'MODEL_UNAVAILABLE_OR_INVALID_OUTPUT') : null,
          metadata: {
            modelUsed: activeModel,
            primaryModel,
            fallbackUsed: isFallbackAttempt,
            fallbackReason: isFallbackAttempt ? 'FALLBACK_ACTIVATED' : null
          }
        };
      } catch (err) {
        lastError = err;
        if (isTransientSameModelError(err) && retry < maxTransientRetries) {
          console.warn(
            `[JIVEXA Gemini Retry] feature=${feature} model=${activeModel} attempt=${retry + 1}/${maxTransientRetries + 1} err=${sanitizeApiErrorMessage(err)}`
          );
          continue;
        }
        break;
      }
    }

    const canSwitchToFallback =
      modelIdx + 1 < modelsToTry.length &&
      isReportFallbackEligibleError(lastError);

    if (canSwitchToFallback) {
      const nextFallbackModel = modelsToTry[modelIdx + 1];
      const errStatus = extractErrorStatus(lastError) || 'ERR';
      const isQuota = isQuotaOrRateLimitError(lastError);
      if (isQuota) {
        fallbackTelemetry.quotaErrors++;
        fallbackTelemetry.lastQuotaErrorAt = new Date().toISOString();
      }
      fallbackTelemetry.fallbackActivations++;
      fallbackTelemetry.lastFallbackAt = new Date().toISOString();
      recordTelemetryError(feature, activeModel, isQuota ? 'QUOTA_OR_RATE_LIMIT' : 'MODEL_FALLBACK', lastError);
      console.warn(
        `[JIVEXA Gemini Fallback] feature=${feature} primaryModel=${primaryModel} status=${errStatus} action=switching_to_fallback fallbackModel=${nextFallbackModel}`
      );
      continue;
    }

    if (lastError) {
      if (isQuotaOrRateLimitError(lastError)) {
        fallbackTelemetry.quotaErrors++;
        fallbackTelemetry.lastQuotaErrorAt = new Date().toISOString();
        recordTelemetryError(feature, activeModel, 'ALL_MODELS_QUOTA_EXHAUSTED', lastError);
      } else {
        fallbackTelemetry.nonQuotaErrors++;
        recordTelemetryError(feature, activeModel, 'API_OR_NETWORK_ERROR', lastError);
      }
    }
    break;
  }

  throw lastError || new Error('Gemini report execution failed');
};

module.exports = {
  PRIMARY_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  REPORT_PRIMARY_MODEL,
  REPORT_FALLBACK_MODEL,
  FRIENDLY_AI_UNAVAILABLE_MESSAGE,
  sanitizeApiErrorMessage,
  extractErrorStatus,
  isQuotaOrRateLimitError,
  isTransientSameModelError,
  isReportFallbackEligibleError,
  resolveFallbackModels,
  resolveReportFallbackModels,
  normalizeReportModel,
  executeWithGeminiQuotaFallback,
  executeReportWithGeminiFallback,
  getGeminiFallbackTelemetry
};
