/**
 * JIVEXA Health - AI Daily Usage & Report Limit Test Suite
 * Verifies:
 * 1. IST date key calculation and 12:00 AM IST reset calculation
 * 2. Report analysis daily limit (3 reports/day)
 * 3. Report deduplication by hash (same report analyzed twice on same day consumes 1 slot)
 * 4. Slot reservation release on invalid/fake non-medical documents
 * 5. Independent Health AI chatbot counter and limit
 * 6. Independent Report Assistant chatbot counter and limit
 * 7. Token and model usage accounting
 * 8. Summary response structure for frontend progress indicators
 */

const assert = require('assert');
const {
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
  _resetMemoryStore
} = require('./src/services/aiUsageService');

let passedTests = 0;
let totalTests = 0;

const runTest = async (name, fn) => {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  ✓ [PASS] ${name}`);
  } catch (err) {
    console.error(`  ✗ [FAIL] ${name}`);
    console.error(`    ${err.message}`);
  }
};

(async () => {
  console.log('\n======================================================');
  console.log('JIVEXA AI DAILY USAGE & LIMITS TEST SUITE');
  console.log('======================================================\n');

  _resetMemoryStore();

  await runTest('1. IST Date Key and Midnight Reset Calculation', async () => {
    const now = new Date();
    const istKey = getIstDateKey(now);
    assert.match(istKey, /^\d{4}-\d{2}-\d{2}$/, 'Date key should match YYYY-MM-DD');

    const resetInfo = getIstNextReset(now);
    assert(resetInfo.resetTimestamp > now.getTime(), 'Reset timestamp must be in the future');
    assert(resetInfo.msRemaining > 0, 'msRemaining must be greater than 0');
    assert(resetInfo.msRemaining <= 24 * 60 * 60 * 1000, 'msRemaining must be <= 24 hours');
    assert.match(resetInfo.formattedRemaining, /\d+h \d+m/, 'formattedRemaining should match Xh Ym');
  });

  await runTest('2. Report Deduplication via SHA-256 Hash', async () => {
    const sampleText1 = 'Hemoglobin: 13.5 g/dL. Total WBC: 7000.';
    const sampleText2 = '  hemoglobin:   13.5 g/dL. total wbc: 7000.  ';
    const hash1 = computeReportHash(sampleText1);
    const hash2 = computeReportHash(sampleText2);
    assert.strictEqual(hash1, hash2, 'Normalized text should generate identical hash');
  });

  await runTest('3. Daily Report Limit (Default: 3 reports/day)', async () => {
    const testUserId = `test_user_report_${Date.now()}`;
    const rep1 = 'Report One Hemoglobin 12.0';
    const rep2 = 'Report Two Fasting Blood Sugar 95';
    const rep3 = 'Report Three Lipid Panel Cholesterol 180';
    const rep4 = 'Report Four Thyroid TSH 2.5';

    // 1st Report
    const r1 = await checkAndReserveReportAnalysis(testUserId, rep1);
    assert.strictEqual(r1.allowed, true);
    assert.strictEqual(r1.used, 1);
    assert.strictEqual(r1.remaining, 2);
    assert.strictEqual(r1.isDuplicate, false);

    // 2nd Report
    const r2 = await checkAndReserveReportAnalysis(testUserId, rep2);
    assert.strictEqual(r2.allowed, true);
    assert.strictEqual(r2.used, 2);
    assert.strictEqual(r2.remaining, 1);
    assert.strictEqual(r2.isDuplicate, false);

    // 3rd Report
    const r3 = await checkAndReserveReportAnalysis(testUserId, rep3);
    assert.strictEqual(r3.allowed, true);
    assert.strictEqual(r3.used, 3);
    assert.strictEqual(r3.remaining, 0);
    assert.strictEqual(r3.isDuplicate, false);

    // 4th Report -> BLOCKED
    const r4 = await checkAndReserveReportAnalysis(testUserId, rep4);
    assert.strictEqual(r4.allowed, false, '4th report must be rejected');
    assert.strictEqual(r4.reason, 'DAILY_REPORT_LIMIT_REACHED');
    assert.strictEqual(r4.remaining, 0);

    // Re-submitting identical Report 1 on same day -> ALLOWED via deduplication without increasing count
    const r1Dupe = await checkAndReserveReportAnalysis(testUserId, rep1);
    assert.strictEqual(r1Dupe.allowed, true, 'Duplicate submission of already processed report must be allowed');
    assert.strictEqual(r1Dupe.isDuplicate, true);
    assert.strictEqual(r1Dupe.used, 3);
  });

  await runTest('4. Slot Release on Invalid / Rejected Document', async () => {
    const testUserId = `test_user_release_${Date.now()}`;
    const badDoc = 'Random grocery list milk eggs bread';

    const res = await checkAndReserveReportAnalysis(testUserId, badDoc);
    assert.strictEqual(res.allowed, true);
    assert.strictEqual(res.used, 1);

    // Simulation: Controller verifies doc is invalid and releases slot
    await releaseReportAnalysisReservation(testUserId, res.hash);

    const summary = await getFullUsageSummary(testUserId);
    assert.strictEqual(summary.reportAnalysis.used, 0, 'Used count should decrement back to 0 on release');
    assert.strictEqual(summary.reportAnalysis.remaining, 3, 'Remaining count should restore to 3');
  });

  await runTest('5. Independent Health AI Chatbot Counter & Limit', async () => {
    const testUserId = `test_user_chat_${Date.now()}`;

    // Verify Chatbot counter starts at 0 while report limit is independent
    const initial = await getFullUsageSummary(testUserId);
    assert.strictEqual(initial.chatbot.used, 0);
    assert.strictEqual(initial.reportAnalysis.used, 0);

    const c1 = await checkAndIncrementChatbot(testUserId);
    assert.strictEqual(c1.allowed, true);
    assert.strictEqual(c1.used, 1);

    const afterOne = await getFullUsageSummary(testUserId);
    assert.strictEqual(afterOne.chatbot.used, 1);
    assert.strictEqual(afterOne.reportAnalysis.used, 0, 'Report count must not change when chatbot is used');
  });

  await runTest('6. Independent Report Chatbot Counter', async () => {
    const testUserId = `test_user_reportchat_${Date.now()}`;

    const rc1 = await checkAndIncrementReportChat(testUserId);
    assert.strictEqual(rc1.allowed, true);
    assert.strictEqual(rc1.used, 1);

    const summary = await getFullUsageSummary(testUserId);
    assert.strictEqual(summary.reportChat.used, 1);
    assert.strictEqual(summary.chatbot.used, 0);
    assert.strictEqual(summary.reportAnalysis.used, 0);
  });

  await runTest('7. Token Consumption and Model Usage Recording', async () => {
    const testUserId = `test_user_metrics_${Date.now()}`;

    await recordServiceMetrics(testUserId, 'HEALTH_AI', {
      inputTokens: 120,
      outputTokens: 85,
      exactRecorded: true,
      modelUsed: 'gemini-2.5-flash'
    });

    await recordServiceMetrics(testUserId, 'REPORT_ANALYZER', {
      inputTokens: 450,
      outputTokens: 300,
      exactRecorded: true,
      modelUsed: 'gemini-3.5-flash-lite'
    });

    const summary = await getFullUsageSummary(testUserId);
    assert.strictEqual(summary.tokens.promptTokens, 570);
    assert.strictEqual(summary.tokens.candidateTokens, 385);
    assert.strictEqual(summary.tokens.totalTokens, 955);
    assert.strictEqual(summary.tokens.exactRecorded, true);
    assert.strictEqual(summary.modelUsage['gemini-2.5-flash'], 1);
    assert.strictEqual(summary.modelUsage['gemini-3.5-flash-lite'], 1);
  });

  await runTest('8. Progress Percentage and Limit Flags in Summary', async () => {
    const testUserId = `test_user_progress_${Date.now()}`;

    await checkAndReserveReportAnalysis(testUserId, 'Report A');
    let summary = await getFullUsageSummary(testUserId);
    assert.strictEqual(summary.reportAnalysis.used, 1);
    assert.strictEqual(summary.reportAnalysis.percentage, 33);
    assert.strictEqual(summary.reportAnalysis.limitReached, false);

    await checkAndReserveReportAnalysis(testUserId, 'Report B');
    await checkAndReserveReportAnalysis(testUserId, 'Report C');
    summary = await getFullUsageSummary(testUserId);
    assert.strictEqual(summary.reportAnalysis.used, 3);
    assert.strictEqual(summary.reportAnalysis.percentage, 100);
    assert.strictEqual(summary.reportAnalysis.limitReached, true);
  });

  console.log(`\n======================================================`);
  console.log(`RESULTS: ${passedTests} / ${totalTests} Passed`);
  console.log(`======================================================\n`);

  if (passedTests !== totalTests) {
    process.exit(1);
  }
})();
