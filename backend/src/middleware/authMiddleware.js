const config = require('../config/env');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { MongoDb } = require('../services/mongoDbService');
const { isDatabaseConnected } = require('../config/db');
const JWT_FALLBACK_SECRET = config.auth.jwtSecret;

const protect = async (req, res, next) => {
  let token;

  // 1. Check for token in Authorization Header (Bearer token format)
  if (req.headers.authorization && req.headers.authorization.toLowerCase().startsWith('bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  }
  // 2. Check isolated admin_token cookie on Admin endpoints before shared token cookie
  else if (req.cookies && req.originalUrl && req.originalUrl.startsWith('/api/admin') && req.cookies.admin_token) {
    token = req.cookies.admin_token;
  }
  // 3. Check for token in Cookies (from httpOnly cookie)
  else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Please login first to access this resource',
      error: 'Not authorized, no token provided'
    });
  }

  try {
    const secretKey = config.auth.jwtSecret || process.env.JWT_SECRET;
    if (!secretKey) {
      return res.status(500).json({ success: false, message: 'Server configuration error: JWT_SECRET is not configured', error: 'JWT_SECRET missing' });
    }
    const decoded = jwt.verify(token, secretKey);

    if (!decoded || (!decoded.id && !decoded.email)) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token payload',
        error: 'Invalid token'
      });
    }

    // Lookup user in MongoDB or resilient store
    let user = null;
    if (decoded.id) {
      user = await MongoDb.users.findById(decoded.id);
    }
    if (!user && decoded.email) {
      user = await MongoDb.users.findOne({ email: String(decoded.email).toLowerCase().trim() });
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User associated with this token no longer exists'
      });
    }

    if (user.accountStatus === 'SUSPENDED') {
      return res.status(403).json({
        success: false,
        message: 'This account has been suspended by an administrator.',
        error: 'ACCOUNT_SUSPENDED'
      });
    }

    // Server-side Session Revocation & Expiration Check
    if (decoded.sessionId) {
      const session = await MongoDb.sessions.findOne({ sessionId: decoded.sessionId });
      if (session) {
        if (session.isRevoked) {
          return res.status(401).json({
            success: false,
            message: 'Authentication session has been revoked. Please login again.',
            error: 'SESSION_REVOKED'
          });
        }
        // Throttled lastActive update (if more than 5 minutes have elapsed)
        const fiveMinsAgo = Date.now() - 5 * 60 * 1000;
        if (!session.lastActive || new Date(session.lastActive).getTime() < fiveMinsAgo) {
          session.lastActive = new Date();
          await session.save().catch(() => {});
        }
      }
      req.currentSessionId = decoded.sessionId;
    } else {
      req.currentSessionId = decoded.sessionId || null;
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('[Auth Middleware Verification Error]:', error.message);
    return res.status(401).json({
      success: false,
      message: 'Authentication session expired or invalid. Please login again.',
      error: error.message
    });
  }
};

// Optional auth middleware (identifies user if token is present, does not block if not)
const optionalProtect = async (req, res, next) => {
  let token;

  if (req.headers.authorization && req.headers.authorization.toLowerCase().startsWith('bearer ')) {
    token = req.headers.authorization.slice(7).trim();
  } else if (req.cookies && req.originalUrl && req.originalUrl.startsWith('/api/admin') && req.cookies.admin_token) {
    token = req.cookies.admin_token;
  } else if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const secretKey = config.auth.jwtSecret || process.env.JWT_SECRET;
    if (!secretKey) {
      return res.status(500).json({ success: false, message: 'Server configuration error: JWT_SECRET is not configured', error: 'JWT_SECRET missing' });
    }
    const decoded = jwt.verify(token, secretKey);

    if (!decoded || (!decoded.id && !decoded.email)) {
      req.user = null;
      return next();
    }

    let user = null;
    if (decoded.id) {
      user = await MongoDb.users.findById(decoded.id);
    }
    if (!user && decoded.email) {
      user = await MongoDb.users.findOne({ email: String(decoded.email).toLowerCase().trim() });
    }

    req.currentSessionId = decoded.sessionId || null;
    req.user = user || null;
    next();
  } catch (error) {
    req.currentSessionId = null;
    req.user = null;
    next();
  }
};

const { hasAdminPermission } = require('../config/adminPermissions');

// Role authorization guard
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `User role '${req.user ? req.user.role : 'Guest'}' is not authorized to perform this action`
      });
    }
    next();
  };
};

// Granular Admin Permission Guard
const authorizeAdminPermission = (permission) => {
  return (req, res, next) => {
    if (!req.user || req.user.role !== 'ADMIN') {
      return res.status(403).json({
        success: false,
        error: 'Administrator authorization required',
        message: 'Administrator authorization required'
      });
    }
    if (!hasAdminPermission(req.user, permission)) {
      return res.status(403).json({
        success: false,
        error: `Admin role '${req.user.adminRole || 'ADMIN'}' lacks required permission: ${permission}`,
        message: `Insufficient admin permission (${permission})`
      });
    }
    next();
  };
};

module.exports = {
  protect,
  optionalProtect,
  authorize,
  authorizeAdminPermission
};
