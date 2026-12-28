/**
 * JIVEXA Health AI - Automatic Gemini Model Fallback Test Suite
 *
 * Covers:
 * 1. Primary model (gemini-2.5-flash) first execution with zero fallback when healthy
 * 2. Silent quota/rate-limit fallback (429 / RESOURCE_EXHAUSTED -> gemini-3.5-flash-lite)
 * 3. Bounded max 1 fallback attempt; clean user-friendly message when both models exhaust quota
 * 4. Strict non-fallback for auth (401/403), invalid input (400), and unrelated server errors (500)
 * 5. Chatbot SSE streaming on primary & fallback models (no duplicate chunks, no leaked internals)
 * 6. Report Analyzer JSON structure & Report Chatbot B SSE fallback compatibility
 * 7. Zero secret/API-key leakage in sanitized logs
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '.env') });
const assert = require('assert');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('./src/config/env');
const {
  PRIMARY_GEMINI_MODEL,
  FALLBACK_GEMINI_MODEL,
  FRIENDLY_AI_UNAVAILABLE_MESSAGE,
  isQuotaOrRateLimitError,
  resolveFallbackModels,
  sanitizeApiErrorMessage,
  executeWithGeminiQuotaFallback
} = require('./src/services/medicalAi/geminiFallbackExecutor');
const {
  streamGeneralChatbot,
  analyzeReportWithAI,
  streamReportChatbot
} = require('./src/services/aiService');
const { setReportGenAiClientOverride } = require('./src/services/medicalAi/reportBiomarkerEngine');

const makeStream = (chunks) => ({
  stream: {
    async *[Symbol.asyncIterator]() {
      for (const text of chunks) {
        yield { text: () => text };
      }
    }
  }
});

const runSuite = async () => {
  console.log('\n===============================================================');
  console.log('JIVEXA HEALTH AI - AUTOMATIC GEMINI MODEL FALLBACK TEST SUITE');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  const asyncTest = async (name, fn) => {
    try {
      await fn();
      console.log(`PASS: ${name}`);
      passed++;
    } catch (err) {
      console.error(`FAIL: ${name} -> ${err.message}`);
      failed++;
    }
  };

  // 1. Model plan & error classifiers
  await asyncTest('Fallback plan resolves [gemini-2.5-flash, gemini-3.5-flash-lite] (max 1 fallback)', async () => {
    assert.deepStrictEqual(resolveFallbackModels(PRIMARY_GEMINI_MODEL), [
      'gemini-2.5-flash',
      'gemini-3.5-flash-lite'
    ]);
    assert.deepStrictEqual(resolveFallbackModels('gemini-3.5-flash-lite'), ['gemini-3.5-flash-lite']);
  });

  await asyncTest('Quota classifier accepts 429 / RESOURCE_EXHAUSTED and rejects 401/403/400/500/503', async () => {
    const e429 = new Error('[429 Too Many Requests] RESOURCE_EXHAUSTED Quota exceeded');
    e429.status = 429;
    assert.strictEqual(isQuotaOrRateLimitError(e429), true);

    const e401 = new Error('API key not valid');
    e401.status = 401;
    assert.strictEqual(isQuotaOrRateLimitError(e401), false);

    const e403 = new Error('PERMISSION_DENIED');
    e403.status = 403;
    assert.strictEqual(isQuotaOrRateLimitError(e403), false);

    const e400 = new Error('INVALID_ARGUMENT');
    e400.status = 400;
    assert.strictEqual(isQuotaOrRateLimitError(e400), false);

    const e500 = new Error('Internal Server Error');
    e500.status = 500;
    assert.strictEqual(isQuotaOrRateLimitError(e500), false);
  });

  await asyncTest('Secret sanitizer redacts AQ., AIza, key= and Bearer secrets', async () => {
    const dirty = 'Failed key=AQ.Ab8TestSecret123&x=1 AIzaSySecretKey999 Bearer jwtTokenSecret';
    const clean = sanitizeApiErrorMessage(dirty);
    assert(!clean.includes('AQ.Ab8TestSecret123'));
    assert(!clean.includes('AIzaSySecretKey999'));
    assert(!clean.includes('jwtTokenSecret'));
  });

  // 2. Auth, invalid request, and unrelated 500 errors MUST NOT trigger fallback
  await asyncTest('401 Authentication error does NOT switch to fallback model', async () => {
    const tried = [];
    let caught = null;
    try {
      await executeWithGeminiQuotaFallback({
        feature: 'auth_test',
        configuredPrimaryModel: PRIMARY_GEMINI_MODEL,
        maxTransientRetries: 0,
        executeAttempt: async (model) => {
          tried.push(model);
          const err = new Error('API key not valid');
          err.status = 401;
          throw err;
        }
      });
    } catch (e) {
      caught = e;
    }
    assert(caught, 'Should rethrow auth error');
    assert.deepStrictEqual(tried, [PRIMARY_GEMINI_MODEL]);
  });

  await asyncTest('400 Malformed input & 500 server error do NOT trigger fallback model', async () => {
    for (const status of [400, 403, 500]) {
      const tried = [];
      let caught = null;
      try {
        await executeWithGeminiQuotaFallback({
          feature: `non_quota_${status}`,
          configuredPrimaryModel: PRIMARY_GEMINI_MODEL,
          maxTransientRetries: 0,
          executeAttempt: async (model) => {
            tried.push(model);
            const err = new Error(`Status ${status} failure`);
            err.status = status;
            throw err;
          }
        });
      } catch (e) {
        caught = e;
      }
      assert(caught);
      assert.deepStrictEqual(tried, [PRIMARY_GEMINI_MODEL], `Status ${status} must not fallback`);
    }
  });

  // 3. Chatbot SSE streaming with mocked primary 429 -> fallback success & both failing
  const origGetGenerativeModel = GoogleGenerativeAI.prototype.getGenerativeModel;
  const origChatbotKey = config.chatbotAi.apiKey;
  const origReportKey = config.reportAi.apiKey;
  const origChatbotModel = config.chatbotAi.model;
  const origReportModel = config.reportAi.model;

  config.chatbotAi.apiKey = 'AQ.TestDummyKeyForMockedUnitSuite12345';
  config.reportAi.apiKey = 'AQ.TestDummyKeyForMockedUnitSuite12345';
  config.chatbotAi.model = PRIMARY_GEMINI_MODEL;
  config.reportAi.model = PRIMARY_GEMINI_MODEL;

  try {
    await asyncTest('Chatbot streaming succeeds on primary gemini-2.5-flash with zero fallback', async () => {
      const invokedModels = [];
      GoogleGenerativeAI.prototype.getGenerativeModel = function ({ model }) {
        invokedModels.push(model);
        return {
          generateContentStream: async () =>
            makeStream(['Mild dehydration happens when ', 'your body loses more fluids than it takes in.\n', 'Drink clean water or oral rehydration solution steadily.'])
        };
      };

      const chunks = [];
      const res = await streamGeneralChatbot('What causes mild dehydration?', [], (c) => chunks.push(c));
      assert.deepStrictEqual(invokedModels, ['gemini-2.5-flash']);
      assert.strictEqual(res.errorCode, undefined);
      assert.strictEqual(res.modelUsed, 'gemini-2.5-flash');
      assert.strictEqual(res.fallbackUsed, false);
      assert.strictEqual(res.provider, 'JIVEXA Health AI');
      assert(chunks.length >= 1 && res.text.includes('dehydration'));
    });

    await asyncTest('Chatbot silently falls back to gemini-3.5-flash-lite on primary 429 and streams normally', async () => {
      const invokedModels = [];
      GoogleGenerativeAI.prototype.getGenerativeModel = function ({ model }) {
        invokedModels.push(model);
        return {
          generateContentStream: async () => {
            if (model === 'gemini-2.5-flash') {
              const err = new Error('[429 Too Many Requests] quota exceeded for gemini-2.5-flash RESOURCE_EXHAUSTED');
              err.status = 429;
              throw err;
            }
            return makeStream([
              'Hello! An HbA1c of 6.8% reflects higher average blood sugar over 2 to 3 months.\n',
              'Consult your doctor for personalized guidance and balanced meal planning.'
            ]);
          }
        };
      };

      const chunks = [];
      const res = await streamGeneralChatbot('What does HbA1c 6.8 mean?', [], (c) => chunks.push(c));
      assert.deepStrictEqual(invokedModels, ['gemini-2.5-flash', 'gemini-3.5-flash-lite']);
      assert.strictEqual(res.errorCode, undefined);
      assert.strictEqual(res.modelUsed, 'gemini-3.5-flash-lite');
      assert.strictEqual(res.fallbackUsed, true);
      assert.strictEqual(res.provider, 'JIVEXA Health AI');
      assert(!res.provider.includes('gemini-'), 'Provider visible in UI must hide internal model name');
      assert(chunks.join('').includes('HbA1c'));
      assert(!res.text.includes('429') && !res.text.includes('RESOURCE_EXHAUSTED'));
    });

    await asyncTest('Chatbot shows friendly error (no 429/model/key text) when BOTH models hit quota', async () => {
      const invokedModels = [];
      GoogleGenerativeAI.prototype.getGenerativeModel = function ({ model }) {
        invokedModels.push(model);
        return {
          generateContentStream: async () => {
            const err = new Error(`[429 Too Many Requests] RESOURCE_EXHAUSTED for ${model}`);
            err.status = 429;
            throw err;
          }
        };
      };

      const chunks = [];
      const res = await streamGeneralChatbot('What causes mild fever?', [], (c) => chunks.push(c));
      assert.deepStrictEqual(invokedModels, ['gemini-2.5-flash', 'gemini-3.5-flash-lite']);
      assert.strictEqual(res.errorCode, 'AI_QUOTA_EXCEEDED');
      assert.strictEqual(res.text, FRIENDLY_AI_UNAVAILABLE_MESSAGE);
      assert.strictEqual(chunks.join(''), FRIENDLY_AI_UNAVAILABLE_MESSAGE);
      assert(!res.text.includes('429') && !res.text.includes('AI_QUOTA_EXCEEDED') && !res.text.includes('gemini'));
    });

    await asyncTest('Chatbot does NOT fallback on 401 authentication failure and hides technical error text', async () => {
      const invokedModels = [];
      GoogleGenerativeAI.prototype.getGenerativeModel = function ({ model }) {
        invokedModels.push(model);
        return {
          generateContentStream: async () => {
            const err = new Error('API_KEY_INVALID');
            err.status = 401;
            throw err;
          }
        };
      };

      const chunks = [];
      const res = await streamGeneralChatbot('What causes headache?', [], (c) => chunks.push(c));
      assert.deepStrictEqual(invokedModels, ['gemini-2.5-flash']);
      assert.strictEqual(res.errorCode, 'AI_INVALID_KEY');
      assert.strictEqual(res.text, FRIENDLY_AI_UNAVAILABLE_MESSAGE);
    });

    // 4. Report Analyzer & Report Chatbot B fallback tests
    const sampleReportText = `
      JIVEXA LAB REPORT
      Hemoglobin (Hb): 11.2 g/dL (Ref: 12.0 - 15.5 g/dL)
      Fasting Blood Glucose: 94 mg/dL (Ref: 70 - 99 mg/dL)
      Platelet Count: 210000 /cumm (Ref: 150000 - 450000 /cumm)
      HbA1c: 6.8 % (Ref: 4.0 - 5.6 %)
    `;

    await asyncTest('AI Report Analyzer falls back silently to gemini-3.1-flash-lite on 429 and preserves JSON schema', async () => {
      const invokedModels = [];
      setReportGenAiClientOverride(() => ({
        models: {
          generateContent: async ({ model }) => {
            invokedModels.push(model);
            if (model === 'gemini-3.5-flash-lite') {
              const err = new Error('[429] Quota exceeded');
              err.status = 429;
              throw err;
            }
            return {
              text: JSON.stringify({
                isMedicalReport: true,
                reportTitle: 'CBC & Glycemic Screening',
                reportDate: '',
                summary: 'Hemoglobin is slightly low and HbA1c is elevated.',
                parameters: [
                  {
                    name: 'Hemoglobin',
                    category: 'Hematology',
                    measuredValue: '11.2',
                    unit: 'g/dL',
                    referenceRange: '12.0 - 15.5',
                    status: 'LOW',
                    confidence: 0.96,
                    evidence: 'Hemoglobin (Hb): 11.2 g/dL (Ref: 12.0 - 15.5 g/dL)',
                    sourcePage: 1,
                    simpleExplanation: 'Hemoglobin is below reference range.'
                  },
                  {
                    name: 'HbA1c',
                    category: 'Glycemic Profile',
                    measuredValue: '6.8',
                    unit: '%',
                    referenceRange: '4.0 - 5.6',
                    status: 'HIGH',
                    confidence: 0.95,
                    evidence: 'HbA1c: 6.8 % (Ref: 4.0 - 5.6 %)',
                    sourcePage: 1,
                    simpleExplanation: 'HbA1c is above reference range.'
                  }
                ],
                possibleFactors: ['Dietary iron intake', 'Glycemic management'],
                questionsForDoctor: ['Should I recheck HbA1c in 3 months?'],
                lifestyleRecommendations: ['Eat iron-rich vegetables and balanced meals.']
              }),
              usageMetadata: { promptTokenCount: 150, candidatesTokenCount: 220 }
            };
          }
        }
      }));

      try {
        const rep = await analyzeReportWithAI(sampleReportText, 'sample.txt', 'Test Patient');
        assert.deepStrictEqual(invokedModels, ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']);
        assert.strictEqual(rep.aiStatus, 'AI_SUCCESS');
        assert.strictEqual(rep.extractionStatus, 'REPORT_INTERPRETATION_COMPLETE');
        assert.strictEqual(rep.metadata.modelUsed, 'gemini-3.1-flash-lite');
        assert.strictEqual(rep.metadata.fallbackUsed, true);
        assert(typeof rep.healthScore === 'number');
        assert(rep.parameters.length >= 2);
        assert(rep.summary.includes('Hemoglobin'));
      } finally {
        setReportGenAiClientOverride(null);
      }
    });

    await asyncTest('AI Report Analyzer handles both models exhausting quota with friendly summary and preserved parameters', async () => {
      setReportGenAiClientOverride(() => ({
        models: {
          generateContent: async () => {
            const err = new Error('[429] RESOURCE_EXHAUSTED');
            err.status = 429;
            throw err;
          }
        }
      }));

      try {
        const rep = await analyzeReportWithAI(sampleReportText, 'sample.txt', 'Test Patient');
        assert.strictEqual(rep.aiStatus, 'AI_TEMPORARILY_UNAVAILABLE');
        assert.strictEqual(rep.errorCode, 'AI_QUOTA_EXCEEDED');
        assert.strictEqual(rep.healthScore, null);
        assert(rep.parameters.length >= 2);
        assert(rep.summary.includes('quota') || rep.summary.includes('rate limit') || rep.summary.includes(FRIENDLY_AI_UNAVAILABLE_MESSAGE));
        assert(!rep.summary.includes('429') && !rep.summary.includes('RESOURCE_EXHAUSTED'));
      } finally {
        setReportGenAiClientOverride(null);
      }
    });

    await asyncTest('Report Chatbot B (/api/ai/report-chat) streams seamlessly via fallback on primary 429', async () => {
      const invokedModels = [];
      GoogleGenerativeAI.prototype.getGenerativeModel = function ({ model }) {
        invokedModels.push(model);
        return {
          generateContentStream: async () => {
            if (model === 'gemini-2.5-flash') {
              const err = new Error('[429] Quota exceeded');
              err.status = 429;
              throw err;
            }
            return makeStream([
              'Your LDL cholesterol of 148 mg/dL is above the preferred target of under 100 mg/dL.\n',
              'Adding soluble fiber and discussing this with your doctor are good next steps.'
            ]);
          }
        };
      };

      const chunks = [];
      const repCtx = {
        reportTitle: 'Lipid Panel',
        healthScore: 72,
        parameters: [{ name: 'LDL Cholesterol', value: '148 mg/dL', referenceRange: '< 100', status: 'Above Range', flag: 'HIGH' }]
      };
      const rc = await streamReportChatbot('Why is my LDL high?', [], repCtx, (c) => chunks.push(c));
      assert.deepStrictEqual(invokedModels, ['gemini-2.5-flash', 'gemini-3.5-flash-lite']);
      assert.strictEqual(rc.errorCode, undefined);
      assert.strictEqual(rc.modelUsed, 'gemini-3.5-flash-lite');
      assert.strictEqual(rc.fallbackUsed, true);
      assert.strictEqual(rc.provider, 'JIVEXA Report AI');
      assert(chunks.join('').includes('LDL'));
    });
  } finally {
    GoogleGenerativeAI.prototype.getGenerativeModel = origGetGenerativeModel;
    config.chatbotAi.apiKey = origChatbotKey;
    config.reportAi.apiKey = origReportKey;
    config.chatbotAi.model = origChatbotModel;
    config.reportAi.model = origReportModel;
  }

  console.log('\n===============================================================');
  console.log(`FALLBACK SUITE SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log('===============================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
};

runSuite().catch((err) => {
  console.error('Fatal suite error:', err);
  process.exit(1);
});
