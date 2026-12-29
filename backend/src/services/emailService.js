const nodemailer = require('nodemailer');
const config = require('../config/env');
const { maskEmail } = require('./otpService');

const BREVO_REQUEST_TIMEOUT_MS = 15000;

/**
 * Redacts API secrets or authorization tokens before logging or returning error strings.
 */
const redactEmailSecrets = (value) => {
  let out = String(value || '');
  const key = config.brevo.apiKey;
  if (key && key.length > 4) {
    out = out.split(key).join('[REDACTED]');
  }
  out = out.replace(/xkeysib-[A-Za-z0-9_-]+/g, '[REDACTED]');
  return out;
};

const escapeHtml = (str) =>
  String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Sends a transactional email via the Brevo REST API v3.
 * Never logs the Brevo API key or sensitive payload credentials.
 */
const sendViaBrevo = async ({ toEmail, toName, subject, htmlContent, textContent }) => {
  const apiKey = config.brevo.apiKey;
  const senderEmail = config.brevo.senderEmail || 'noreply@jivexahealth.com';
  const senderName = config.brevo.senderName || 'Jivexa Health';
  const apiUrl = config.brevo.apiUrl || 'https://api.brevo.com/v3/smtp/email';

  if (!apiKey) {
    return {
      success: false,
      code: 'BREVO_NOT_CONFIGURED',
      error: 'Transactional email service (Brevo) is not configured.'
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), BREVO_REQUEST_TIMEOUT_MS);

  try {
    const response = await globalThis.fetch(apiUrl, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': apiKey
      },
      body: JSON.stringify({
        sender: {
          name: senderName,
          email: senderEmail
        },
        to: [
          {
            email: toEmail,
            ...(toName ? { name: toName } : {})
          }
        ],
        subject,
        htmlContent,
        ...(textContent ? { textContent } : {})
      }),
      signal: controller.signal
    });

    const rawBody = await response.text().catch(() => '');
    let parsedBody = null;
    try {
      parsedBody = rawBody ? JSON.parse(rawBody) : null;
    } catch (_) {}

    if (!response.ok) {
      const upstreamReason = redactEmailSecrets(
        parsedBody?.message || parsedBody?.code || rawBody || `HTTP ${response.status}`
      );
      console.error(
        `[Brevo Email Error] Status=${response.status} Recipient=${maskEmail(toEmail)} Reason=${upstreamReason}`
      );
      return {
        success: false,
        status: response.status,
        code: response.status === 401 || response.status === 403 ? 'EMAIL_PROVIDER_AUTH_FAILED' : 'EMAIL_DELIVERY_FAILED',
        error: 'Unable to send verification email right now. Please try again shortly.'
      };
    }

    const messageId = parsedBody?.messageId || null;
    console.log(`[Brevo Email] Sent "${subject}" to ${maskEmail(toEmail)} (messageId=${messageId || 'ok'})`);
    return {
      success: true,
      provider: 'brevo',
      messageId
    };
  } catch (err) {
    const safeMsg = redactEmailSecrets(err?.name === 'AbortError' ? 'Brevo API request timed out' : err?.message);
    console.error(`[Brevo Email Error] Recipient=${maskEmail(toEmail)} Error=${safeMsg}`);
    return {
      success: false,
      code: err?.name === 'AbortError' ? 'EMAIL_TIMEOUT' : 'EMAIL_DELIVERY_FAILED',
      error: 'Unable to reach email delivery service. Please try again shortly.'
    };
  } finally {
    clearTimeout(timeoutId);
  }
};

/**
 * Fallback SMTP dispatch using Nodemailer when Brevo is not configured.
 */
const sendViaSmtp = async ({ toEmail, subject, htmlContent, textContent }) => {
  const transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.secure,
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass
    }
  });

  const info = await transporter.sendMail({
    from: config.smtp.from || `"${config.brevo.senderName}" <${config.smtp.user || config.brevo.senderEmail}>`,
    to: toEmail,
    subject,
    html: htmlContent,
    ...(textContent ? { text: textContent } : {})
  });

  console.log(`[SMTP Email] Sent "${subject}" to ${maskEmail(toEmail)} (messageId=${info?.messageId || 'ok'})`);
  return {
    success: true,
    provider: 'smtp',
    messageId: info?.messageId || null
  };
};

/**
 * Unified transactional email sender prioritizing Brevo Transactional Email API.
 */
const sendTransactionalEmail = async ({ toEmail, toName = '', subject, htmlContent, textContent = '' }) => {
  const cleanEmail = String(toEmail || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, code: 'INVALID_EMAIL', error: 'Valid email address is required' };
  }

  if (config.brevo.isConfigured()) {
    return sendViaBrevo({ toEmail: cleanEmail, toName, subject, htmlContent, textContent });
  }

  if (config.smtp.isConfigured()) {
    try {
      return await sendViaSmtp({ toEmail: cleanEmail, subject, htmlContent, textContent });
    } catch (err) {
      console.error(`[SMTP Email Error] Recipient=${maskEmail(cleanEmail)} Error=${redactEmailSecrets(err?.message)}`);
      return {
        success: false,
        code: 'EMAIL_DELIVERY_FAILED',
        error: 'Unable to dispatch email via SMTP. Please try again shortly.'
      };
    }
  }

  return {
    success: false,
    code: 'EMAIL_SERVICE_UNCONFIGURED',
    error: 'Transactional email service (Brevo) is not configured.'
  };
};

const getOtpCopyForPurpose = (purpose) => {
  switch (purpose) {
    case 'login_otp':
      return {
        subject: 'Your Jivexa Health Sign-In Verification Code',
        heading: 'Sign In to Jivexa Health OS',
        lead: 'Use the 6-digit verification code below to complete your secure sign-in:'
      };
    case 'login_2fa':
      return {
        subject: 'Your Jivexa Health Two-Factor Authentication Code',
        heading: 'Two-Factor Verification Code',
        lead: 'A password sign-in attempt requires this 6-digit security code to continue:'
      };
    case 'password_reset':
      return {
        subject: 'Your Jivexa Health Password Reset Code',
        heading: 'Password Reset Verification Code',
        lead: 'Use the 6-digit code below to verify your password reset request:'
      };
    case 'email_verification':
    case 'signup_verification':
    default:
      return {
        subject: 'Verify Your Jivexa Health Email Address',
        heading: 'Verify Your Email Address',
        lead: 'Welcome to Jivexa Health OS. Enter this 6-digit verification code to verify your email and activate your account:'
      };
  }
};

/**
 * Dispatches a 6-digit OTP verification email via Brevo Transactional Email API.
 * Never logs the plaintext OTP code or API credentials.
 */
const sendOTPEmail = async (emailOrPayload, maybeOptions = {}) => {
  const opts =
    emailOrPayload && typeof emailOrPayload === 'object'
      ? emailOrPayload
      : { email: emailOrPayload, ...(maybeOptions && typeof maybeOptions === 'object' ? maybeOptions : {}) };

  const cleanEmail = String(opts.email || '').trim().toLowerCase();
  const otpCode = String(opts.otpCode || opts.code || '').trim();
  const recipientName = String(opts.name || '').trim();
  const purpose = String(opts.purpose || 'signup_verification');
  const expiresInMinutes = Number(opts.expiresInMinutes) || 5;

  if (!cleanEmail || !cleanEmail.includes('@')) {
    return { success: false, code: 'INVALID_EMAIL', error: 'Valid email address is required' };
  }
  if (!/^\d{6}$/.test(otpCode)) {
    return { success: false, code: 'INVALID_OTP_PAYLOAD', error: 'Valid 6-digit verification code is required' };
  }

  const copy = getOtpCopyForPurpose(purpose);
  const safeName = escapeHtml(recipientName || 'there');

  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; background: #ffffff; border: 1px solid #d1fae5; border-radius: 14px; color: #0f172a;">
      <div style="border-bottom: 2px solid #059669; padding-bottom: 14px; margin-bottom: 20px;">
        <span style="display: inline-block; font-size: 12px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: #047857; background: #ecfdf5; padding: 4px 10px; border-radius: 999px;">Jivexa Health OS</span>
        <h2 style="margin: 10px 0 0 0; font-size: 20px; color: #064e3b;">${copy.heading}</h2>
      </div>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">Hello ${safeName},</p>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">${copy.lead}</p>
      <div style="margin: 24px 0; padding: 18px 20px; background: #f0fdf4; border: 1px dashed #10b981; border-radius: 12px; text-align: center;">
        <span style="font-family: 'Courier New', monospace; font-size: 32px; font-weight: 900; letter-spacing: 8px; color: #065f46;">${otpCode}</span>
      </div>
      <p style="font-size: 13px; line-height: 1.6; color: #475569;">
        This verification code expires in <strong>${expiresInMinutes} minutes</strong> and can only be used once.
      </p>
      <p style="font-size: 12px; line-height: 1.5; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 14px; margin-top: 22px;">
        Never share this code with anyone. Jivexa Health support will never ask for your verification code. If you did not request this email, you can safely ignore it.
      </p>
    </div>
  `;

  const textContent =
    `Jivexa Health OS - ${copy.heading}\n\n` +
    `Hello ${recipientName || 'there'},\n` +
    `${copy.lead}\n\n` +
    `Verification Code: ${otpCode}\n` +
    `Expires in: ${expiresInMinutes} minutes.\n\n` +
    `Never share this code with anyone. If you did not request this, ignore this message.`;

  return sendTransactionalEmail({
    toEmail: cleanEmail,
    toName: recipientName,
    subject: copy.subject,
    htmlContent,
    textContent
  });
};

/**
 * Dispatches password reset instructions & token via Brevo (or SMTP fallback).
 */
const sendPasswordResetEmail = async ({ email, name = '', resetToken, expiresInMinutes = 15 }) => {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !resetToken) {
    return { success: false, code: 'INVALID_RESET_PAYLOAD', error: 'Email and reset token are required' };
  }

  const safeName = escapeHtml(name || 'there');
  const safeToken = escapeHtml(resetToken);
  const htmlContent = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 28px; background: #ffffff; border: 1px solid #d1fae5; border-radius: 14px; color: #0f172a;">
      <h2 style="margin: 0 0 12px 0; color: #064e3b;">Jivexa Health Password Reset</h2>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">Hello ${safeName},</p>
      <p style="font-size: 14px; line-height: 1.6; color: #334155;">Use the security reset token below on the Jivexa Password Reset screen:</p>
      <div style="margin: 18px 0; padding: 14px 16px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; font-family: monospace; font-size: 13px; word-break: break-all; color: #0f172a;">
        ${safeToken}
      </div>
      <p style="font-size: 13px; color: #475569;">This token expires in <strong>${expiresInMinutes} minutes</strong>.</p>
    </div>
  `;

  const textContent = `Hello ${name || 'there'},\n\nYour Jivexa Health password reset token is:\n${resetToken}\n\nThis token expires in ${expiresInMinutes} minutes.`;

  return sendTransactionalEmail({
    toEmail: cleanEmail,
    toName: name,
    subject: 'Reset Your Jivexa Health Password',
    htmlContent,
    textContent
  });
};

/**
 * Legacy helper retained for compatibility with password-reset or non-OTP resend callers.
 */
const resendVerificationEmail = async (email, rawToken = null, name = '') => {
  const cleanEmail = email ? email.trim().toLowerCase() : '';
  if (!cleanEmail) {
    return { success: false, error: 'Valid email address is required' };
  }

  if (rawToken) {
    return sendPasswordResetEmail({ email: cleanEmail, name, resetToken: rawToken });
  }

  const frontendBase = config.server.frontendUrl || 'https://jivexahealth.com';
  const redirectUrl = `${frontendBase.replace(/\/$/, '')}/login?verified=true`;

  return sendTransactionalEmail({
    toEmail: cleanEmail,
    toName: name,
    subject: 'Verify your Jivexa Health Account',
    htmlContent: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
        <h2 style="color: #059669;">Jivexa Health Account Verification</h2>
        <p>Welcome to Jivexa Health OS. Please click the button below to continue to your account:</p>
        <a href="${redirectUrl}" style="display: inline-block; background-color: #059669; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; margin: 16px 0;">Open Jivexa Health</a>
      </div>
    `,
    textContent: `Open Jivexa Health: ${redirectUrl}`
  });
};

module.exports = {
  sendTransactionalEmail,
  sendOTPEmail,
  sendPasswordResetEmail,
  resendVerificationEmail,
  redactEmailSecrets
};
