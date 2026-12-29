/**
 * JIVEXA Health OS - Comprehensive Brevo Email OTP Integration Test Suite
 *
 * Tests Brevo Transactional Email API dispatch, cryptographic 6-digit OTP generation,
 * 5-minute validity window, 60-second resend cooldown, 5-attempt lockout & invalidation,
 * bcrypt hash storage, rate limiting, replay prevention, signup/login/2FA/rollback flows,
 * and secret redaction across logs and API responses.
 */

const assert = require('assert');
const http = require('http');
const { PassThrough } = require('stream');

// Configure Brevo credentials for this test run (synthetic test key, never logged)
const TEST_BREVO_API_KEY = 'xkeysib-test-secret-do-not-leak-0123456789abcdef';
process.env.BREVO_API_KEY = TEST_BREVO_API_KEY;
process.env.BREVO_SENDER_EMAIL = 'noreply@jivexahealth.com';
process.env.BREVO_SENDER_NAME = 'Jivexa Health';

const config = require('./src/config/env');
const { MongoDb } = require('./src/services/mongoDbService');
const { clearAllRateLimitersForTests } = require('./src/middleware/rateLimitMiddleware');
const { sendOTPEmail, redactEmailSecrets } = require('./src/services/emailService');
const { OTP_EXPIRATION_MINUTES, OTP_MAX_ATTEMPTS, OTP_RESEND_COOLDOWN_SECONDS } = require('./src/services/otpService');
const { app } = require('./src/server');

let passed = 0;
let failed = 0;

function check(condition, label, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ✓ [PASS] ${label}`);
  } else {
    failed += 1;
    console.error(`  ✗ [FAIL] ${label}${detail ? ` -> ${detail}` : ''}`);
  }
}

function invokeApp(method, path, { headers = {}, body = null } = {}) {
  return new Promise((resolve, reject) => {
    const rawBody = body ? JSON.stringify(body) : '';
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';
    const req = new http.IncomingMessage(socket);
    req.method = method;
    req.url = path;
    req.originalUrl = path;
    req.headers = {
      host: '127.0.0.1:4000',
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(rawBody)),
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
    };
    if (rawBody) req.push(rawBody);
    req.push(null);

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return origWrite(chunk, ...args);
    };

    res.end = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch (_) {}
      const out = { status: res.statusCode, headers: res.getHeaders(), data: json, raw: text };
      origEnd(chunk, ...args);
      resolve(out);
      return res;
    };

    app(req, res, (err) => {
      if (err) return reject(err);
      if (!res.headersSent) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not Found' }));
      }
    });
  });
}

async function runSuite() {
  console.log('\n==============================================================');
  console.log('JIVEXA BREVO EMAIL OTP VERIFICATION TEST SUITE');
  console.log('==============================================================\n');

  const originalFetch = globalThis.fetch;
  const capturedBrevoCalls = [];
  let simulatedBrevoStatus = 201;
  let simulatedBrevoErrorBody = null;
  const capturedLogs = [];
  const origConsoleLog = console.log;
  const origConsoleError = console.error;

  const interceptLogs = () => {
    console.log = (...args) => {
      capturedLogs.push(args.join(' '));
      origConsoleLog(...args);
    };
    console.error = (...args) => {
      capturedLogs.push(args.join(' '));
      origConsoleError(...args);
    };
  };

  const restoreLogs = () => {
    console.log = origConsoleLog;
    console.error = origConsoleError;
  };

  globalThis.fetch = async (url, init = {}) => {
    if (String(url).includes('api.brevo.com')) {
      const parsedBody = init.body ? JSON.parse(init.body) : null;
      const otpMatch = String(parsedBody?.textContent || '').match(/Verification Code:\s*(\d{6})/);
      capturedBrevoCalls.push({
        url: String(url),
        method: init.method,
        headers: init.headers || {},
        body: parsedBody,
        extractedOtp: otpMatch ? otpMatch[1] : null
      });

      const status = simulatedBrevoStatus;
      const responsePayload =
        status >= 200 && status < 300
          ? { messageId: `<brevo-test-${capturedBrevoCalls.length}@jivexahealth.com>` }
          : simulatedBrevoErrorBody || { message: 'Upstream Brevo error' };

      return {
        ok: status >= 200 && status < 300,
        status,
        text: async () => JSON.stringify(responsePayload)
      };
    }
    return originalFetch(url, init);
  };

  const runId = Date.now();
  const patientEmail = `brevo.patient.${runId}@example.com`;
  const doctorEmail = `brevo.doctor.${runId}@example.com`;
  const failSignupEmail = `brevo.fail.${runId}@example.com`;
  const rateLimitEmail = `brevo.ratelimit.${runId}@example.com`;
  const password = 'BrevoStrong@2026!';

  try {
    interceptLogs();

    // 1. Config & Environment Verification
    check(config.brevo.isConfigured() === true, 'config.brevo.isConfigured() detects BREVO_API_KEY');
    check(config.brevo.senderEmail === 'noreply@jivexahealth.com', 'BREVO_SENDER_EMAIL read correctly');
    check(config.brevo.senderName === 'Jivexa Health', 'BREVO_SENDER_NAME read correctly');
    check(config.auth.otpEnabled === true, 'OTP automatically active when BREVO_API_KEY is configured');
    check(OTP_EXPIRATION_MINUTES === 5, 'OTP validity configured to 5 minutes');
    check(OTP_RESEND_COOLDOWN_SECONDS === 60, 'Resend cooldown configured to 60 seconds');
    check(OTP_MAX_ATTEMPTS === 5, 'Maximum verification attempts configured to 5');

    // 2. Direct Brevo Transactional API & Redaction Check
    {
      const directRes = await sendOTPEmail({
        email: `direct.${runId}@example.com`,
        name: 'Direct Check',
        otpCode: '482913',
        purpose: 'signup_verification',
        expiresInMinutes: 5
      });
      const call = capturedBrevoCalls[capturedBrevoCalls.length - 1];
      check(directRes.success === true && directRes.provider === 'brevo', 'sendOTPEmail dispatches via Brevo API');
      check(call.url === 'https://api.brevo.com/v3/smtp/email', 'Uses Brevo v3 transactional email endpoint');
      check(call.headers['api-key'] === TEST_BREVO_API_KEY, 'Sends BREVO_API_KEY in api-key request header');
      check(
        call.body?.sender?.name === 'Jivexa Health' && call.body?.sender?.email === 'noreply@jivexahealth.com',
        'Sender matches Jivexa Health <noreply@jivexahealth.com>'
      );
      check(
        String(call.body?.htmlContent || '').includes('482913') && String(call.body?.textContent || '').includes('5 minutes'),
        'Email HTML and text payload include 6-digit OTP and 5-minute validity'
      );

      // Secret redaction check
      const redacted = redactEmailSecrets(`Failure using key ${TEST_BREVO_API_KEY}`);
      check(!redacted.includes(TEST_BREVO_API_KEY) && redacted.includes('[REDACTED]'), 'redactEmailSecrets strips BREVO_API_KEY');
    }

    // 3. Signup Flow -> Creates Unverified Account + Sends Brevo OTP (No JWT Issued Yet)
    {
      const callsBefore = capturedBrevoCalls.length;
      const signupRes = await invokeApp('POST', '/api/auth/register/patient', {
        body: { name: 'Brevo QA Patient', email: patientEmail, password, age: 29 }
      });

      check(signupRes.status === 201 && signupRes.data?.success === true, 'Patient signup returns 201 while awaiting OTP');
      check(signupRes.data?.requireOtp === true && signupRes.data?.requireEmailConfirmation === true, 'Signup response requires OTP verification');
      check(!signupRes.data?.token && !signupRes.headers['set-cookie'], 'Unverified signup response issues NO JWT token or auth cookie');
      check(signupRes.data?.expiresInSeconds === 300 && signupRes.data?.cooldownSeconds === 60, 'Signup exposes 300s expiry and 60s cooldown');
      check(capturedBrevoCalls.length === callsBefore + 1, 'Signup sends exactly 1 Brevo transactional OTP email');

      const otp1 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      check(/^\d{6}$/.test(otp1), 'Generated valid 6-digit CSPRNG OTP');

      // Verify DB stores ONLY bcrypt hash, never plaintext
      const storedOtp = await MongoDb.otps.findLatestActive(patientEmail, 'signup_verification');
      check(Boolean(storedOtp), 'OTP metadata stored in EmailOtp collection');
      check(storedOtp.codeHash.startsWith('$2') && storedOtp.codeHash !== otp1, 'OTP stored strictly as bcrypt hash (no plaintext)');
      check(!('plainOtp' in storedOtp) && !('otp' in storedOtp), 'No plaintext OTP fields stored on EmailOtp document');
      const ttlDiff = new Date(storedOtp.expiresAt).getTime() - new Date(storedOtp.resendAvailableAt).getTime();
      check(Math.abs(ttlDiff - 4 * 60 * 1000) < 5000, 'OTP expires 5 minutes after creation (4 minutes after 60s cooldown)');

      const pendingUser = await MongoDb.users.findOne({ email: patientEmail });
      check(pendingUser.emailVerified === false && pendingUser.accountStatus === 'PENDING_EMAIL_VERIFICATION', 'User starts unverified in DB');

      // 4. Unverified Password Login Blocked + Prompts OTP Without Issuing JWT
      const preVerifyLogin = await invokeApp('POST', '/api/auth/login', {
        body: { email: patientEmail, password }
      });
      check(preVerifyLogin.status === 403 && preVerifyLogin.data?.code === 'EMAIL_VERIFICATION_REQUIRED', 'Unverified user password login blocked with 403');
      check(preVerifyLogin.data?.requireOtp === true && !preVerifyLogin.data?.token, 'Blocked login prompts OTP and returns NO JWT');

      // 5. 60-Second Resend Cooldown Enforcement
      const immediateResend = await invokeApp('POST', '/api/auth/resend-otp', {
        body: { email: patientEmail, purpose: 'signup_verification' }
      });
      check(immediateResend.status === 429 && immediateResend.data?.code === 'OTP_COOLDOWN_ACTIVE', 'Immediate resend blocked by 60s cooldown (HTTP 429)');
      check(Boolean(immediateResend.headers['retry-after']), 'Cooldown response sets Retry-After HTTP header');

      // Age cooldown past 60s in stored record to test resend + superseding invalidation
      storedOtp.resendAvailableAt = new Date(Date.now() - 2000);
      if (typeof storedOtp.save === 'function') {
        await storedOtp.save();
      } else {
        await MongoDb.otps.deleteMany({ email: patientEmail });
        await MongoDb.otps.create({ ...storedOtp, resendAvailableAt: new Date(Date.now() - 2000) });
      }

      const resendOk = await invokeApp('POST', '/api/auth/resend-otp', {
        body: { email: patientEmail, purpose: 'signup_verification' }
      });
      check(resendOk.status === 200 && resendOk.data?.success === true, 'Resend succeeds once 60s cooldown elapses');
      const otp2 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      check(/^\d{6}$/.test(otp2), 'Resend issues fresh 6-digit OTP');

      // Prior OTP #1 must be invalidated and fail verification
      const tryOldOtp = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp1, purpose: 'signup_verification' }
      });
      check(tryOldOtp.status === 400 && !tryOldOtp.data?.token, 'Superseded OTP #1 is invalidated and rejected');

      // Also check Purpose Scope Mismatch rejects OTP #2 when submitted as login_otp
      const wrongScope = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp2, purpose: 'login_otp' }
      });
      check(wrongScope.status === 400 && !wrongScope.data?.token, 'OTP issued for signup cannot be misused for login_otp');

      // 6. Maximum 5 Verification Attempts & Exhaustion Invalidation
      let lastBadRes = null;
      for (let attempt = 1; attempt <= 5; attempt++) {
        const wrongCode = otp2 === '000000' ? '111111' : '000000';
        lastBadRes = await invokeApp('POST', '/api/auth/verify-otp', {
          body: { email: patientEmail, code: wrongCode, purpose: 'signup_verification' }
        });
      }
      check(lastBadRes.status === 400 && lastBadRes.data?.code === 'MAX_ATTEMPTS_EXCEEDED', '5th failed attempt locks/invalidates active OTP');

      // Even the previously valid otp2 must now be rejected because max attempts exceeded!
      const tryOtpAfterLockout = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp2, purpose: 'signup_verification' }
      });
      check(tryOtpAfterLockout.status === 400 && tryOtpAfterLockout.data?.code === 'MAX_ATTEMPTS_EXCEEDED', 'Correct OTP cannot succeed after 5 failed attempts');

      // 7. Re-issue after exhaustion (reset cooldown for test), test 5-minute expiration check
      const latestExhausted = await MongoDb.otps.findLatest(patientEmail, 'signup_verification');
      if (latestExhausted) {
        if (typeof latestExhausted.save === 'function') {
          latestExhausted.resendAvailableAt = new Date(Date.now() - 2000);
          await latestExhausted.save();
        } else {
          await MongoDb.otps.deleteMany({ email: patientEmail });
          await MongoDb.otps.create({ ...latestExhausted, resendAvailableAt: new Date(Date.now() - 2000) });
        }
      }

      const sendOtp3 = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'signup_verification' }
      });
      check(sendOtp3.status === 200, 'Fresh OTP #3 sent after invalidation and cooldown');
      const otp3 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;

      // Test Expiration by forcing expiresAt into past temporarily on OTP #3
      const activeOtp3 = await MongoDb.otps.findLatestActive(patientEmail, 'signup_verification');
      if (typeof activeOtp3.save === 'function') {
        activeOtp3.expiresAt = new Date(Date.now() - 10000);
        await activeOtp3.save();
      } else {
        await MongoDb.otps.deleteMany({ email: patientEmail });
        await MongoDb.otps.create({ ...activeOtp3, expiresAt: new Date(Date.now() - 10000) });
      }
      const expiredRes = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp3, purpose: 'signup_verification' }
      });
      check(expiredRes.status === 400 && expiredRes.data?.code === 'EXPIRED', 'Expired OTP (>5 min) is rejected and invalidated');

      // 8. Fresh OTP #4 -> Valid Verify -> Single-Use Invalidation + Replay Prevention
      const postExpiryOtp = await MongoDb.otps.findLatest(patientEmail, 'signup_verification');
      if (postExpiryOtp) {
        if (typeof postExpiryOtp.save === 'function') {
          postExpiryOtp.resendAvailableAt = new Date(Date.now() - 2000);
          await postExpiryOtp.save();
        } else {
          await MongoDb.otps.deleteMany({ email: patientEmail });
          await MongoDb.otps.create({ ...postExpiryOtp, resendAvailableAt: new Date(Date.now() - 2000) });
        }
      }
      const sendOtp4 = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'signup_verification' }
      });
      check(sendOtp4.status === 200, 'Fresh OTP #4 sent cleanly');
      const otp4 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;

      const verifyOk = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp4, purpose: 'signup_verification' }
      });
      check(verifyOk.status === 200 && verifyOk.data?.success === true && Boolean(verifyOk.data?.token), 'Valid OTP #4 verifies user and issues JWT');
      check(verifyOk.data?.user?.emailVerified === true && verifyOk.data?.user?.accountStatus === 'ACTIVE', 'User becomes ACTIVE + emailVerified=true');

      // Replay check on used OTP #4
      const replayRes = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp4, purpose: 'signup_verification' }
      });
      check(replayRes.status === 400 && replayRes.data?.code === 'OTP_ALREADY_USED', 'Replaying an already-used OTP fails with OTP_ALREADY_USED');

      // Protected /api/auth/me check with newly verified token
      const meRes = await invokeApp('GET', '/api/auth/me', {
        headers: { Authorization: `Bearer ${verifyOk.data.token}` }
      });
      check(meRes.status === 200 && meRes.data?.user?.email === patientEmail, 'Authenticated session works immediately after OTP verification');

      // 9. Standard Login (Verified, 2FA Off) + 2FA Login + Passwordless Email OTP Login
      const verifiedLogin = await invokeApp('POST', '/api/auth/login', {
        body: { email: patientEmail, password }
      });
      check(verifiedLogin.status === 200 && Boolean(verifiedLogin.data?.token), 'Verified patient logs in cleanly with password');

      // Enable twoFactorEnabled on profile -> password login triggers login_2fa OTP challenge
      const enable2faRes = await invokeApp('PUT', '/api/auth/profile', {
        headers: { Authorization: `Bearer ${verifiedLogin.data.token}` },
        body: { twoFactorEnabled: true }
      });
      check(enable2faRes.status === 200 && enable2faRes.data?.user?.twoFactorEnabled === true, '2FA OTP toggle persists via PUT /api/auth/profile');

      const login2faChallenge = await invokeApp('POST', '/api/auth/login', {
        body: { email: patientEmail, password }
      });
      check(
        login2faChallenge.status === 202 && login2faChallenge.data?.requireOtp === true && login2faChallenge.data?.otpPurpose === 'login_2fa' && !login2faChallenge.data?.token,
        '2FA-enabled login requires login_2fa Brevo OTP before issuing JWT'
      );
      const otp2fa = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;

      const verify2faRes = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp2fa, purpose: 'login_2fa' }
      });
      check(verify2faRes.status === 200 && Boolean(verify2faRes.data?.token), '2FA OTP verification issues authenticated session');

      // Passwordless Email OTP Sign In flow (`login_otp`)
      clearAllRateLimitersForTests();
      const sendLoginOtpRes = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'login_otp' }
      });
      check(sendLoginOtpRes.status === 200 && sendLoginOtpRes.data?.otpPurpose === 'login_otp', 'Email OTP login code dispatched via Brevo');
      const loginOtpCode = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;

      const verifyLoginOtpRes = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: loginOtpCode, purpose: 'login_otp' }
      });
      check(verifyLoginOtpRes.status === 200 && Boolean(verifyLoginOtpRes.data?.token), 'Email OTP login verifies and issues JWT');

      // Forgot password dispatches reset token via Brevo cleanly
      const forgotRes = await invokeApp('POST', '/api/auth/forgot-password', {
        body: { email: patientEmail }
      });
      check(forgotRes.status === 200 && forgotRes.data?.success === true, 'Forgot password endpoint succeeds cleanly');
      const resetCall = capturedBrevoCalls[capturedBrevoCalls.length - 1];
      check(
        resetCall.body?.subject === 'Reset Your Jivexa Health Password' && String(resetCall.body?.textContent || '').includes('password reset token'),
        'Forgot password delivers reset token email via Brevo API'
      );
    }

    // 10. Doctor Signup -> Pending Email Verification -> OTP Verify -> PENDING_VERIFICATION (preserves Admin review)
    {
      const docSignup = await invokeApp('POST', '/api/auth/register/doctor', {
        body: {
          name: 'Dr. Brevo Verify',
          email: doctorEmail,
          password,
          phone: '+91 98765 00001',
          professionalDetails: {
            qualifications: 'MBBS, MD',
            specialization: 'General Physician',
            nmcRegistrationNumber: 'NMC-991827',
            clinicName: 'Jivexa Clinic',
            clinicAddress: 'Bengaluru, Karnataka'
          }
        }
      });
      check(docSignup.status === 201 && docSignup.data?.requireOtp === true && !docSignup.data?.token, 'Doctor signup requires Brevo OTP before issuing session');
      const docOtp = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      const docVerify = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: doctorEmail, code: docOtp, purpose: 'signup_verification' }
      });
      check(
        docVerify.status === 200 && docVerify.data?.user?.emailVerified === true && docVerify.data?.user?.accountStatus === 'PENDING_VERIFICATION',
        'Doctor email verify preserves PENDING_VERIFICATION status for Admin NMC approval'
      );
    }

    // 11. Per-Email Send Rate Limiting (max 5 requests / 15 min)
    {
      clearAllRateLimitersForTests();
      await invokeApp('POST', '/api/auth/register/patient', {
        body: { name: 'Rate Limit User', email: rateLimitEmail, password }
      });

      let hit429 = false;
      for (let i = 0; i < 6; i++) {
        // Expire cooldown between calls so we test the 15-min sliding-window limiter cleanly
        const latest = await MongoDb.otps.findLatest(rateLimitEmail, 'signup_verification');
        if (latest) {
          if (typeof latest.save === 'function') {
            latest.resendAvailableAt = new Date(Date.now() - 2000);
            await latest.save();
          } else {
            await MongoDb.otps.deleteMany({ email: rateLimitEmail });
            await MongoDb.otps.create({ ...latest, resendAvailableAt: new Date(Date.now() - 2000) });
          }
        }
        const r = await invokeApp('POST', '/api/auth/send-otp', {
          body: { email: rateLimitEmail, purpose: 'signup_verification' }
        });
        if (r.status === 429 && r.data?.code === 'OTP_RATE_LIMIT_EXCEEDED') {
          hit429 = true;
          break;
        }
      }
      check(hit429 === true, 'Per-email send OTP sliding-window rate limiter blocks 6th request with HTTP 429 OTP_RATE_LIMIT_EXCEEDED');

      clearAllRateLimitersForTests();
      let hitVerify429 = false;
      for (let i = 0; i < 12; i++) {
        const vr = await invokeApp('POST', '/api/auth/verify-otp', {
          body: { email: rateLimitEmail, code: '123456', purpose: 'signup_verification' }
        });
        if (vr.status === 429 && vr.data?.code === 'OTP_VERIFY_RATE_LIMIT_EXCEEDED') {
          hitVerify429 = true;
          break;
        }
      }
      check(hitVerify429 === true, 'Verify OTP sliding-window rate limiter blocks excessive requests with HTTP 429 OTP_VERIFY_RATE_LIMIT_EXCEEDED');
    }

    // 12. Signup Failure Atomic Rollback + Secret Non-Exposure
    {
      simulatedBrevoStatus = 401;
      simulatedBrevoErrorBody = { message: `Unauthorized using ${TEST_BREVO_API_KEY}` };
      const failedSignup = await invokeApp('POST', '/api/auth/register/patient', {
        body: { name: 'Rollback Test', email: failSignupEmail, password }
      });
      check(failedSignup.status === 502 && failedSignup.data?.success === false, 'Upstream Brevo 401 fails safely with HTTP 502');
      check(!JSON.stringify(failedSignup.data).includes(TEST_BREVO_API_KEY), 'Failed response does not expose BREVO_API_KEY');
      const leftoverUser = await MongoDb.users.findOne({ email: failSignupEmail });
      check(leftoverUser === null, 'Failed Brevo delivery rolls back unverified User so retry signup stays unblocked');
      simulatedBrevoStatus = 201;
      simulatedBrevoErrorBody = null;
    }

    // 13. Zero-Secret & Zero-Plaintext-OTP Log Audit
    {
      restoreLogs();
      const allLogText = capturedLogs.join('\n');
      const allOtps = capturedBrevoCalls.map((c) => c.extractedOtp).filter(Boolean);
      const leakedKey = allLogText.includes(TEST_BREVO_API_KEY);
      const leakedOtp = allOtps.some((code) => allLogText.includes(code));
      check(!leakedKey, 'BREVO_API_KEY never appeared in any backend log line');
      check(!leakedOtp, 'No plaintext 6-digit OTP code appeared in any backend log line');
    }
  } finally {
    restoreLogs();
    globalThis.fetch = originalFetch;
    // Cleanup synthetic test records created in localStore/DB during this test run
    for (const em of [patientEmail, doctorEmail, failSignupEmail, rateLimitEmail]) {
      const u = await MongoDb.users.findOne({ email: em }).catch(() => null);
      if (u?._id) {
        const pid = String(u._id);
        const pat = await MongoDb.patients.findOne({ userId: pid }).catch(() => null);
        if (pat?._id) await MongoDb.patients.deleteById(pat._id).catch(() => {});
        const doc = await MongoDb.doctors.findOne({ userId: pid }).catch(() => null);
        if (doc?._id) await MongoDb.doctors.deleteById(doc._id).catch(() => {});
        const hid = await MongoDb.healthIds.findOne({ userId: pid }).catch(() => null);
        if (hid?._id) await MongoDb.healthIds.deleteById(hid._id).catch(() => {});
        await MongoDb.users.deleteById(pid).catch(() => {});
      }
      await MongoDb.otps.deleteMany({ email: em }).catch(() => {});
    }
  }

  console.log('\n==============================================================');
  console.log(`BREVO OTP TEST SUMMARY: ${passed} PASSED | ${failed} FAILED`);
  console.log('==============================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

runSuite().catch((err) => {
  console.error('Fatal test suite error:', err);
  process.exit(1);
});
