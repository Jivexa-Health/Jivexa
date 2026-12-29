const { getClientIp } = require('../utils/deviceDetector');

const rateLimitStores = [];

/**
 * Creates a reusable sliding-window rate limiter middleware.
 * Cleans expired timestamps automatically to avoid unbounded memory growth.
 */
const createRateLimiter = ({
  name = 'rate_limit',
  windowMs = 15 * 60 * 1000,
  maxRequests = 10,
  keyFn = null,
  code = 'RATE_LIMIT_EXCEEDED',
  message = 'Too many requests. Please wait before trying again.'
} = {}) => {
  const buckets = new Map();
  rateLimitStores.push(buckets);

  return (req, res, next) => {
    const rawKey = typeof keyFn === 'function' ? keyFn(req) : getClientIp(req);
    const key = String(rawKey || 'anonymous').trim().toLowerCase();
    const now = Date.now();

    // Opportunistic sweep when map grows large
    if (buckets.size > 2000) {
      for (const [k, timestamps] of buckets.entries()) {
        const fresh = timestamps.filter((ts) => now - ts < windowMs);
        if (fresh.length === 0) {
          buckets.delete(k);
        } else {
          buckets.set(k, fresh);
        }
      }
    }

    const recent = (buckets.get(key) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      const oldestTs = recent[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldestTs)) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      res.set('X-RateLimit-Remaining', '0');
      return res.status(429).json({
        success: false,
        code,
        limiter: name,
        retryAfterSeconds,
        error: `${message} Try again in ${retryAfterSeconds}s.`,
        message: `${message} Try again in ${retryAfterSeconds}s.`
      });
    }

    recent.push(now);
    buckets.set(key, recent);
    res.set('X-RateLimit-Remaining', String(Math.max(0, maxRequests - recent.length)));
    return next();
  };
};

const clearAllRateLimitersForTests = () => {
  for (const store of rateLimitStores) {
    store.clear();
  }
};

const buildEmailKey = (req, prefix) => {
  const email = String(req.body?.email || req.user?.email || '').trim().toLowerCase();
  const purpose = String(req.body?.purpose || req.body?.otpPurpose || 'default').trim().toLowerCase();
  return email ? `${prefix}:${purpose}:${email}` : `${prefix}:ip:${getClientIp(req)}`;
};

const sendOtpIpLimiter = createRateLimiter({
  name: 'otp_send_ip',
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  keyFn: (req) => `otp_send_ip:${getClientIp(req)}`,
  code: 'OTP_RATE_LIMIT_EXCEEDED',
  message: 'Too many verification code requests from this network.'
});

const sendOtpEmailLimiter = createRateLimiter({
  name: 'otp_send_email',
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  keyFn: (req) => buildEmailKey(req, 'otp_send_email'),
  code: 'OTP_RATE_LIMIT_EXCEEDED',
  message: 'Maximum verification code requests reached for this email.'
});

const verifyOtpIpLimiter = createRateLimiter({
  name: 'otp_verify_ip',
  windowMs: 15 * 60 * 1000,
  maxRequests: 25,
  keyFn: (req) => `otp_verify_ip:${getClientIp(req)}`,
  code: 'OTP_VERIFY_RATE_LIMIT_EXCEEDED',
  message: 'Too many verification attempts from this network.'
});

const verifyOtpEmailLimiter = createRateLimiter({
  name: 'otp_verify_email',
  windowMs: 15 * 60 * 1000,
  maxRequests: 10,
  keyFn: (req) => buildEmailKey(req, 'otp_verify_email'),
  code: 'OTP_VERIFY_RATE_LIMIT_EXCEEDED',
  message: 'Too many verification attempts for this email.'
});

const authEndpointIpLimiter = createRateLimiter({
  name: 'auth_ip',
  windowMs: 15 * 60 * 1000,
  maxRequests: 120,
  keyFn: (req) => `auth_ip:${getClientIp(req)}`,
  code: 'AUTH_RATE_LIMIT_EXCEEDED',
  message: 'Too many authentication requests.'
});

module.exports = {
  createRateLimiter,
  clearAllRateLimitersForTests,
  sendOtpIpLimiter,
  sendOtpEmailLimiter,
  verifyOtpIpLimiter,
  verifyOtpEmailLimiter,
  authEndpointIpLimiter
};
