/**
 * JIVEXA Health OS - Brevo Email OTP Pre-Signup & Auth Verification Suite
 *
 * Tests:
 * - Pre-signup OTP verification required server-side BEFORE account creation (Patient & Doctor)
 * - Brevo Transactional Email API dispatch (headers, sender Jivexa Health <noreply@jivexahealth.com>, content)
 * - 6-digit CSPRNG OTP, bcrypt hash storage (no plaintext), 5-min expiry, 60s resend cooldown, 5 max attempts
 * - Duplicate email detection, email mismatch / token replay prevention, rate limiting (429)
 * - Doctor verification status preservation (PENDING_VERIFICATION) & incomplete form proof preservation
 * - Login OTP (`login_otp`), 2FA (`login_2fa`), Forgot Password, & secret/OTP log non-exposure
 */

const assert = require('assert');
const http = require('http');
const { PassThrough } = require('stream');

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

async function expireCooldown(email, purpose = 'signup_verification') {
  const latest = await MongoDb.otps.findLatest(email, purpose);
  if (!latest) return;
  if (typeof latest.save === 'function') {
    latest.resendAvailableAt = new Date(Date.now() - 2000);
    await latest.save();
  } else {
    await MongoDb.otps.deleteMany({ email, purpose });
    await MongoDb.otps.create({ ...latest, resendAvailableAt: new Date(Date.now() - 2000) });
  }
}

async function runSuite() {
  console.log('\n==============================================================');
  console.log('JIVEXA BREVO PRE-SIGNUP & EMAIL OTP VERIFICATION SUITE');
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
  const changedEmail = `brevo.changed.${runId}@example.com`;
  const failSendEmail = `brevo.fail.${runId}@example.com`;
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
      const redacted = redactEmailSecrets(`Failure using key ${TEST_BREVO_API_KEY}`);
      check(!redacted.includes(TEST_BREVO_API_KEY) && redacted.includes('[REDACTED]'), 'redactEmailSecrets strips BREVO_API_KEY');
    }

    // 3. Account Creation Strictly Blocked Server-Side Before Email Verification
    {
      const blockPatient = await invokeApp('POST', '/api/auth/register/patient', {
        body: { name: 'Unverified Patient', email: patientEmail, password, age: 29 }
      });
      check(
        blockPatient.status === 403 && blockPatient.data?.code === 'EMAIL_VERIFICATION_REQUIRED' && !blockPatient.data?.token,
        'Patient signup without verified OTP is rejected with 403 EMAIL_VERIFICATION_REQUIRED'
      );
      check((await MongoDb.users.findOne({ email: patientEmail })) === null, 'Zero DB user written when Patient OTP not verified');

      const blockDoctor = await invokeApp('POST', '/api/auth/register/doctor', {
        body: {
          name: 'Dr. Unverified',
          email: doctorEmail,
          password,
          phone: '+91 98765 00001',
          professionalDetails: {
            qualifications: 'MBBS, MD',
            specialization: 'General Physician',
            nmcRegistrationNumber: 'NMC-111222',
            clinicName: 'Jivexa Clinic',
            clinicAddress: 'Bengaluru'
          }
        }
      });
      check(
        blockDoctor.status === 403 && blockDoctor.data?.code === 'EMAIL_VERIFICATION_REQUIRED' && !blockDoctor.data?.token,
        'Doctor signup without verified OTP is rejected with 403 EMAIL_VERIFICATION_REQUIRED'
      );
      check((await MongoDb.users.findOne({ email: doctorEmail })) === null, 'Zero DB user written when Doctor OTP not verified');

      // Also reject Ambulance / Pharmacy coming-soon roles identically
      const blockPharmacy = await invokeApp('POST', '/api/auth/signup', {
        body: { name: 'Pharmacy Test', email: `pharm.${runId}@example.com`, password, role: 'PHARMACY' }
      });
      check(blockPharmacy.status === 403, 'Pharmacy signup remains blocked (Coming Soon)');
    }

    // 4. Pre-Signup Send OTP -> Hash Storage, 5-Min Expiry, Cooldown, Resend, Max Attempts, Expiration
    let patientVerificationToken = '';
    {
      const callsBefore = capturedBrevoCalls.length;
      const sendRes = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'signup_verification', preSignup: true, name: 'Brevo QA Patient' }
      });
      check(sendRes.status === 200 && sendRes.data?.preRegistration === true, 'Pre-signup send-otp succeeds before user account exists');
      check(sendRes.data?.expiresInSeconds === 300 && sendRes.data?.cooldownSeconds === 60, 'Send OTP returns 300s expiry and 60s cooldown');
      check(capturedBrevoCalls.length === callsBefore + 1, 'Brevo email dispatched once for pre-signup send-otp');

      const otp1 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      check(/^\d{6}$/.test(otp1), 'Generated valid 6-digit CSPRNG OTP');

      const storedOtp = await MongoDb.otps.findLatestActive(patientEmail, 'signup_verification');
      check(Boolean(storedOtp), 'OTP metadata stored in EmailOtp collection');
      check(storedOtp.codeHash.startsWith('$2') && storedOtp.codeHash !== otp1, 'OTP stored strictly as bcrypt hash (no plaintext)');
      check(!('plainOtp' in storedOtp) && !('otp' in storedOtp), 'No plaintext OTP fields stored on EmailOtp document');

      // 60s resend cooldown enforced
      const immediateResend = await invokeApp('POST', '/api/auth/resend-otp', {
        body: { email: patientEmail, purpose: 'signup_verification', preSignup: true }
      });
      check(immediateResend.status === 429 && immediateResend.data?.code === 'OTP_COOLDOWN_ACTIVE', 'Resend within 60s blocked (HTTP 429)');
      check(Boolean(immediateResend.headers['retry-after']), 'Cooldown sets Retry-After HTTP header');

      // Age cooldown past 60s -> resend invalidates OTP #1
      await expireCooldown(patientEmail, 'signup_verification');
      const resendOk = await invokeApp('POST', '/api/auth/resend-otp', {
        body: { email: patientEmail, purpose: 'signup_verification', preSignup: true }
      });
      check(resendOk.status === 200 && resendOk.data?.success === true, 'Resend succeeds once 60s cooldown elapses');
      const otp2 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;

      const tryOldOtp = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp1, purpose: 'signup_verification' }
      });
      check(tryOldOtp.status === 400 && !tryOldOtp.data?.verificationToken, 'Superseded OTP #1 is invalidated and rejected');

      // Purpose scope mismatch
      const wrongScope = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp2, purpose: 'login_otp' }
      });
      check(wrongScope.status === 404 && !wrongScope.data?.verificationToken, 'Pre-signup email rejected for login_otp purpose');

      // 5 wrong attempts invalidate OTP #2
      let fifthBad = null;
      for (let i = 1; i <= 5; i++) {
        const wrongCode = otp2 === '000000' ? '111111' : '000000';
        fifthBad = await invokeApp('POST', '/api/auth/verify-otp', {
          body: { email: patientEmail, code: wrongCode, purpose: 'signup_verification' }
        });
      }
      check(fifthBad.status === 400 && fifthBad.data?.code === 'MAX_ATTEMPTS_EXCEEDED', '5th failed OTP attempt locks/invalidates active OTP');

      const tryOtp2AfterLock = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp2, purpose: 'signup_verification' }
      });
      check(tryOtp2AfterLock.status === 400 && tryOtp2AfterLock.data?.code === 'MAX_ATTEMPTS_EXCEEDED', 'Valid OTP #2 rejected after 5 failures');

      // Expired OTP (>5 min) rejected
      await expireCooldown(patientEmail, 'signup_verification');
      await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'signup_verification', preSignup: true }
      });
      const otp3 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      const activeOtp3 = await MongoDb.otps.findLatestActive(patientEmail, 'signup_verification');
      await MongoDb.otps.deleteMany({ email: patientEmail, purpose: 'signup_verification' });
      await MongoDb.otps.create({ ...activeOtp3, expiresAt: new Date(Date.now() - 10000) });

      const expiredRes = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp3, purpose: 'signup_verification' }
      });
      check(expiredRes.status === 400 && expiredRes.data?.code === 'EXPIRED', 'Expired OTP (>5 min) is rejected and invalidated');

      // Fresh OTP #4 -> Verify succeeds & issues verificationToken (NO user session JWT yet)
      await expireCooldown(patientEmail, 'signup_verification');
      const send4 = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'signup_verification', preSignup: true }
      });
      check(send4.status === 200, 'Fresh OTP #4 sent after expiration');
      const otp4 = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;

      const verify4 = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp4, purpose: 'signup_verification' }
      });
      check(
        verify4.status === 200 &&
          verify4.data?.verified === true &&
          verify4.data?.preRegistration === true &&
          Boolean(verify4.data?.verificationToken) &&
          !verify4.data?.token,
        'Pre-signup OTP verification returns verificationToken without creating session yet'
      );
      patientVerificationToken = verify4.data.verificationToken;

      // Replaying used OTP #4 fails
      const replayOtp4 = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp4, purpose: 'signup_verification' }
      });
      check(replayOtp4.status === 400 && replayOtp4.data?.code === 'OTP_ALREADY_USED', 'Replaying used pre-signup OTP fails with OTP_ALREADY_USED');
    }

    // 5. Email Change Defense & Verified Patient Registration Completion
    {
      // Attempt to register a DIFFERENT email (`changedEmail`) using `patientEmail`'s proof token -> must fail!
      const mismatchedRes = await invokeApp('POST', '/api/auth/register/patient', {
        body: {
          name: 'Email Change Spoof',
          email: changedEmail,
          password,
          emailVerificationToken: patientVerificationToken
        }
      });
      check(
        mismatchedRes.status === 403 && mismatchedRes.data?.code === 'EMAIL_VERIFICATION_INVALID',
        'Changing email invalidates prior verificationToken (rejected with 403)'
      );
      check((await MongoDb.users.findOne({ email: changedEmail })) === null, 'Changed unverified email is NOT created in DB');

      // Complete registration for verified `patientEmail`
      const patCreate = await invokeApp('POST', '/api/auth/register/patient', {
        body: {
          name: 'Brevo Verified Patient',
          email: patientEmail,
          password,
          age: 29,
          emailVerificationToken: patientVerificationToken
        }
      });
      check(
        patCreate.status === 201 &&
          patCreate.data?.success === true &&
          Boolean(patCreate.data?.token) &&
          patCreate.data?.user?.emailVerified === true &&
          patCreate.data?.user?.accountStatus === 'ACTIVE',
        'Verified Patient registration creates ACTIVE verified account and issues session JWT'
      );

      // Duplicate email rejected on send-otp AND signup
      clearAllRateLimitersForTests();
      const dupSendOtp = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'signup_verification', preSignup: true }
      });
      check(dupSendOtp.status === 409 && dupSendOtp.data?.code === 'EMAIL_ALREADY_REGISTERED', 'send-otp rejects already-registered email with 409');

      const dupSignup = await invokeApp('POST', '/api/auth/register/patient', {
        body: {
          name: 'Duplicate Patient',
          email: patientEmail,
          password,
          emailVerificationToken: patientVerificationToken
        }
      });
      check(dupSignup.status === 409 && dupSignup.data?.code === 'EMAIL_ALREADY_REGISTERED', 'Duplicate registration rejected with 409');

      // Existing login + 2FA + Email OTP login + Forgot Password still preserved
      const loginOk = await invokeApp('POST', '/api/auth/login', {
        body: { email: patientEmail, password }
      });
      check(loginOk.status === 200 && Boolean(loginOk.data?.token), 'Verified patient logs in cleanly with password');

      const enable2fa = await invokeApp('PUT', '/api/auth/profile', {
        headers: { Authorization: `Bearer ${loginOk.data.token}` },
        body: { twoFactorEnabled: true }
      });
      check(enable2fa.status === 200 && enable2fa.data?.user?.twoFactorEnabled === true, '2FA OTP setting persists via PUT /api/auth/profile');

      const login2faChallenge = await invokeApp('POST', '/api/auth/login', {
        body: { email: patientEmail, password }
      });
      check(
        login2faChallenge.status === 202 && login2faChallenge.data?.otpPurpose === 'login_2fa' && !login2faChallenge.data?.token,
        '2FA login requires login_2fa OTP challenge before issuing JWT'
      );
      const otp2fa = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      const verify2fa = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: otp2fa, purpose: 'login_2fa' }
      });
      check(verify2fa.status === 200 && Boolean(verify2fa.data?.token), '2FA OTP verifies and issues session');

      clearAllRateLimitersForTests();
      const sendLoginOtp = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: patientEmail, purpose: 'login_otp' }
      });
      check(sendLoginOtp.status === 200 && sendLoginOtp.data?.otpPurpose === 'login_otp', 'Passwordless Email OTP login code dispatched via Brevo');
      const loginOtp = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      const verifyLoginOtp = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: patientEmail, code: loginOtp, purpose: 'login_otp' }
      });
      check(verifyLoginOtp.status === 200 && Boolean(verifyLoginOtp.data?.token), 'Email OTP login verifies and issues JWT');

      const forgotRes = await invokeApp('POST', '/api/auth/forgot-password', {
        body: { email: patientEmail }
      });
      check(forgotRes.status === 200 && forgotRes.data?.success === true, 'Forgot password dispatches reset email via Brevo');
    }

    // 6. Doctor Pre-Signup OTP Flow + Validation Preservation + Admin Pending Verification Preservation
    {
      await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: doctorEmail, purpose: 'signup_verification', preSignup: true, name: 'Dr. Brevo Verify' }
      });
      const docOtp = capturedBrevoCalls[capturedBrevoCalls.length - 1].extractedOtp;
      const docVerify = await invokeApp('POST', '/api/auth/verify-otp', {
        body: { email: doctorEmail, code: docOtp, purpose: 'signup_verification' }
      });
      check(docVerify.status === 200 && Boolean(docVerify.data?.verificationToken), 'Doctor pre-signup OTP verified');
      const docToken = docVerify.data.verificationToken;

      // Incomplete Doctor details should return 400 WITHOUT burning emailVerificationToken
      const docIncomplete = await invokeApp('POST', '/api/auth/register/doctor', {
        body: {
          name: 'Dr. Brevo Verify',
          email: doctorEmail,
          password,
          emailVerificationToken: docToken
        }
      });
      check(docIncomplete.status === 400, 'Incomplete Doctor fields return 400 validation error');

      const docComplete = await invokeApp('POST', '/api/auth/register/doctor', {
        body: {
          name: 'Dr. Brevo Verify',
          email: doctorEmail,
          password,
          phone: '+91 98765 00001',
          emailVerificationToken: docToken,
          professionalDetails: {
            qualifications: 'MBBS, MD',
            specialization: 'General Physician',
            nmcRegistrationNumber: 'NMC-991827',
            clinicName: 'Jivexa Clinic',
            clinicAddress: 'Bengaluru, Karnataka'
          }
        }
      });
      check(
        docComplete.status === 201 &&
          Boolean(docComplete.data?.token) &&
          docComplete.data?.user?.emailVerified === true &&
          docComplete.data?.user?.accountStatus === 'PENDING_VERIFICATION' &&
          docComplete.data?.user?.doctorVerification?.status === 'PENDING',
        'Doctor creation succeeds after OTP verification and preserves PENDING_VERIFICATION workflow'
      );

      // Reusing consumed docToken fails even if email changed or retried
      const replayProof = await invokeApp('POST', '/api/auth/register/doctor', {
        body: {
          name: 'Dr. Replay Proof',
          email: doctorEmail,
          password,
          phone: '+91 98765 00001',
          emailVerificationToken: docToken,
          professionalDetails: {
            qualifications: 'MBBS',
            specialization: 'General Physician',
            nmcRegistrationNumber: 'NMC-991828',
            clinicName: 'Clinic',
            clinicAddress: 'Bengaluru'
          }
        }
      });
      check(replayProof.status === 409, 'Reusing registration email returns 409 duplicate rejection');
    }

    // 7. Rate Limiting & Brevo Upstream Error Non-Exposure
    {
      clearAllRateLimitersForTests();
      let hitSend429 = false;
      for (let i = 0; i < 6; i++) {
        await expireCooldown(rateLimitEmail, 'signup_verification');
        const r = await invokeApp('POST', '/api/auth/send-otp', {
          body: { email: rateLimitEmail, purpose: 'signup_verification', preSignup: true }
        });
        if (r.status === 429 && r.data?.code === 'OTP_RATE_LIMIT_EXCEEDED') {
          hitSend429 = true;
          break;
        }
      }
      check(hitSend429 === true, 'Per-email send OTP sliding-window rate limiter blocks 6th request with HTTP 429');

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
      check(hitVerify429 === true, 'Verify OTP sliding-window rate limiter blocks excessive requests with HTTP 429');

      const { getEmailDiagnostics } = require('./src/services/emailService');
      const config = require('./src/config/env');

      // Test env key/sender sanitization
      const prevRawKey = process.env.BREVO_API_KEY;
      const prevRawSender = process.env.BREVO_SENDER_EMAIL;
      process.env.BREVO_API_KEY = `  "Bearer ${TEST_BREVO_API_KEY}"  `;
      process.env.BREVO_SENDER_EMAIL = '"Jivexa Health <noreply@jivexahealth.com>"';
      check(config.brevo.apiKey === TEST_BREVO_API_KEY, 'config.brevo.apiKey strips quotes, whitespace, and Bearer prefix');
      check(config.brevo.senderEmail === 'noreply@jivexahealth.com', 'config.brevo.senderEmail extracts clean sender address');
      process.env.BREVO_API_KEY = prevRawKey;
      process.env.BREVO_SENDER_EMAIL = prevRawSender;

      simulatedBrevoStatus = 401;
      simulatedBrevoErrorBody = { message: `Unauthorized using ${TEST_BREVO_API_KEY}` };
      const failedSend = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: failSendEmail, purpose: 'signup_verification', preSignup: true }
      });
      check(failedSend.status === 502 && failedSend.data?.success === false, 'Upstream Brevo 401 fails safely with HTTP 502');
      check(failedSend.data?.code === 'EMAIL_PROVIDER_AUTH_FAILED', 'Upstream Brevo 401 sets EMAIL_PROVIDER_AUTH_FAILED code');
      check(!JSON.stringify(failedSend.data).includes(TEST_BREVO_API_KEY), 'Failed response does not expose BREVO_API_KEY');

      simulatedBrevoErrorBody = { message: 'We have detected an unrecognized IP address 34.1.2.3. Add to Authorized IPs.' };
      const ipBlockedSend = await invokeApp('POST', '/api/auth/send-otp', {
        body: { email: failSendEmail, purpose: 'signup_verification', preSignup: true }
      });
      const ipDiag = getEmailDiagnostics();
      check(
        ipBlockedSend.status === 502 &&
          ipBlockedSend.data?.code === 'EMAIL_PROVIDER_AUTH_FAILED' &&
          ipDiag.lastCategory === 'IP_NOT_AUTHORIZED' &&
          !JSON.stringify(ipDiag).includes(TEST_BREVO_API_KEY) &&
          !JSON.stringify(ipDiag).includes(failSendEmail),
        'Brevo IP authorization block classifies IP_NOT_AUTHORIZED safely with zero secret/PII leakage'
      );

      simulatedBrevoStatus = 201;
      simulatedBrevoErrorBody = null;
    }

    // 8. Zero-Secret & Zero-Plaintext-OTP Log Audit
    {
      restoreLogs();
      const allLogText = capturedLogs.join('\n');
      const allOtps = capturedBrevoCalls.map((c) => c.extractedOtp).filter(Boolean);
      check(!allLogText.includes(TEST_BREVO_API_KEY), 'BREVO_API_KEY never appeared in any backend log line');
      check(!allOtps.some((code) => allLogText.includes(code)), 'No plaintext 6-digit OTP code appeared in any backend log line');
    }
  } finally {
    restoreLogs();
    globalThis.fetch = originalFetch;
    for (const em of [patientEmail, doctorEmail, changedEmail, failSendEmail, rateLimitEmail]) {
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
