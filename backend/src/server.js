const config = require('./config/env');
config.validateEnv();

const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');

const { connectDB, disconnectDB, isMongoConfigured, checkDatabaseHealth, isDatabaseConnected } = require('./config/db');
const { MongoDb } = require('./services/mongoDbService');
const { initializeSuperAdmin } = require('./services/adminBootstrapService');
const { runIdentityMigration } = require('../scripts/migrate-users-to-role-collections');

const app = express();

// Trust proxy for secure cookies behind reverse proxies (Render, Cloudflare, Vercel, etc.)
app.set('trust proxy', 1);

// Configure CORS for Cookie & Authorization header transmission across trusted JIVEXA origins
const configuredCorsOrigins = (process.env.CORS_ORIGINS || '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

const ALLOWED_EXACT_ORIGINS = new Set([
  config.server.frontendUrl.replace(/\/$/, ''),
  'https://jivexahealth.com',
  'https://www.jivexahealth.com',
  'https://jivexa-mvp.vercel.app',
  'https://frontend-beryl-two-18.vercel.app',
  'https://jivexa.in',
  'https://www.jivexa.in',
  ...configuredCorsOrigins
].filter(Boolean));

const isAllowedCorsOrigin = (origin) => {
  if (!origin) return true; // Non-browser clients, health probes, and local server tests
  const cleanOrigin = origin.replace(/\/$/, '');
  if (ALLOWED_EXACT_ORIGINS.has(cleanOrigin)) return true;
  if (/^https:\/\/(?:[a-z0-9-]+\.)?jivexahealth\.com$/i.test(cleanOrigin)) return true;
  if (/^https:\/\/(?:jivexa|frontend)[a-z0-9-]*\.vercel\.app$/i.test(cleanOrigin)) return true;
  if (/^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(?::\d+)?$/i.test(cleanOrigin)) return true;
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    callback(null, isAllowedCorsOrigin(origin));
  },
  credentials: true,
  optionsSuccessStatus: 204,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type',
    'Authorization',
    'Cookie',
    'X-Requested-With',
    'Accept',
    'Origin',
    'Accept-Language',
    'Range'
  ],
  exposedHeaders: ['Set-Cookie']
};

app.use(cors(corsOptions));
app.options('*', cors(corsOptions));

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// Handle JSON syntax parsing errors safely
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON payload', message: err.message });
  }
  next(err);
});

app.use(cookieParser());

// Security Headers & Recursive NoSQL Operator Sanitization
const sanitizeObjectKeys = (val) => {
  if (!val || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map(sanitizeObjectKeys);
  const clean = {};
  for (const [k, v] of Object.entries(val)) {
    if (k.startsWith('$') || k === '__proto__' || k === 'constructor' || k === 'prototype') {
      continue;
    }
    clean[k] = sanitizeObjectKeys(v);
  }
  return clean;
};

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObjectKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObjectKeys(req.query);
  }
  next();
});

// Database connection guard middleware for auth endpoints
const requireDbConnection = (req, res, next) => {
  if (!isDatabaseConnected() && (!MongoDb || !MongoDb.isAvailable || !MongoDb.isAvailable())) {
    return res.status(503).json({
      success: false,
      error: 'Database is not connected',
      message: 'Database service is currently unavailable. Please ensure MongoDB is connected.'
    });
  }
  next();
};

// Auth, Clinical, Doctor, Admin, Pharmacy, Ambulance & AI API Routes
const authRoutes = require('./routes/authRoutes');
app.use('/api/auth', requireDbConnection, authRoutes);
app.use('/user', requireDbConnection, authRoutes);
app.use('/api/doctors', requireDbConnection, require('./routes/doctorRoutes'));
app.use('/api/doctor', requireDbConnection, require('./routes/doctorAuthRoutes'));
app.use('/api/admin', requireDbConnection, require('./routes/adminRoutes'));
app.use('/api/support', requireDbConnection, require('./routes/supportRoutes'));
app.use('/api/health-id', requireDbConnection, require('./routes/healthIdRoutes'));
app.use('/api/appointments', requireDbConnection, require('./routes/appointmentRoutes'));
app.use('/api/prescriptions', requireDbConnection, require('./routes/prescriptionRoutes'));
app.use('/api/pharmacy', require('./routes/pharmacyRoutes'));
app.use('/api/ambulance', require('./routes/ambulanceRoutes'));
app.use('/api/ai', requireDbConnection, require('./routes/aiRoutes'));

// System Health Check Endpoint (HTTP 200 only when MongoDB is connected & responsive; HTTP 503 when unavailable)
app.get('/api/health', async (req, res) => {
  const isMongo = isMongoConfigured();
  let dbStatus = { configured: isMongo, connected: false, readyState: 0, state: 'DISCONNECTED' };
  try {
    dbStatus = await checkDatabaseHealth();
  } catch (_) {
    dbStatus = { configured: isMongo, connected: false, readyState: 0, state: 'UNAVAILABLE' };
  }

  const isConnected = Boolean(dbStatus.connected);
  const isResilientReady = Boolean(MongoDb && MongoDb.isAvailable && MongoDb.isAvailable());
  const httpStatus = isConnected ? 200 : 503;

  res.status(httpStatus).json({
    status: isConnected ? 'OK' : 'UNAVAILABLE',
    service: 'JIVEXA Health OS Backend Service',
    database: isConnected ? 'MongoDB Atlas' : 'MongoDB Atlas (Unavailable)',
    activeDatabase: isConnected
      ? 'MongoDB Atlas'
      : (isResilientReady ? 'Local Resilient Standby (Atlas Disconnected)' : 'DISCONNECTED'),
    resilientMode: !isConnected && isResilientReady,
    uptime: Math.round(process.uptime()),
    uptimeSeconds: Math.round(process.uptime()),
    authProvider: 'Native JWT / MongoDB Auth',
    otp: {
      enabled: config.auth.otpEnabled,
      provider: config.brevo.isConfigured() ? 'BREVO' : (config.smtp.isConfigured() ? 'SMTP' : 'NONE'),
      configured: config.brevo.isConfigured() || config.smtp.isConfigured(),
      status: config.auth.otpEnabled ? 'ACTIVE' : 'DISABLED'
    },
    mvpMode: {
      patientMvpOnly: config.auth.patientMvpOnly,
      mode: 'PATIENT_AND_DOCTOR_MVP',
      activeModules: [
        'PATIENT_SIGNUP',
        'PATIENT_LOGIN',
        'EMAIL_VERIFICATION',
        'PATIENT_DASHBOARD',
        'PATIENT_PROFILE',
        'FIND_DOCTOR',
        'APPOINTMENT_BOOKING',
        'AI_HEALTH_REPORT_ANALYZER',
        'AI_HEALTH_CHATBOT',
        'HEALTH_RECORDS',
        'HEALTH_ID',
        'DOCTOR_PORTAL',
        'DOCTOR_DASHBOARD',
        'DOCTOR_APPOINTMENT_MANAGEMENT'
      ],
      upcomingModules: [
        { name: 'Pharmacy & Medicine Delivery', version: 'V3', status: 'COMING_SOON' },
        { name: 'Ambulance Partner Emergency Fleet', version: 'V4', status: 'COMING_SOON' },
        { name: 'Hospital & Healthcare Ecosystem Admin', version: 'V5', status: 'COMING_SOON' }
      ]
    },
    mongodb: {
      configured: Boolean(dbStatus.configured),
      connected: isConnected,
      readyState: dbStatus.readyState ?? 0,
      state: dbStatus.state || (isConnected ? 'CONNECTED' : 'DISCONNECTED'),
      database: dbStatus.database || 'MongoDB Atlas',
      ...(dbStatus.name ? { name: dbStatus.name } : {}),
      message: dbStatus.message || (isConnected ? 'MongoDB Atlas connected and responsive' : 'MongoDB is not currently connected')
    },
    timestamp: new Date().toISOString()
  });
});

app.get('/', (req, res) => {
  res.json({
    status: 'OK',
    service: 'JIVEXA Health OS Backend Service',
    database: 'MongoDB Atlas',
    timestamp: new Date().toISOString()
  });
});

// Global catch-all Express error handler
app.use((err, req, res, next) => {
  console.warn('[Server] Express error caught safely:', err.message);
  if (res.headersSent) {
    return next(err);
  }
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error'
  });
});

// Process safety guards to prevent unhandled EventEmitter or rejection crashes
process.on('unhandledRejection', (reason) => {
  console.warn('[Process] Handled unhandled rejection:', reason?.message || reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Process] Fatal uncaught exception:', err?.stack || err);
  process.exit(1);
});

const PORT = config.server.port;
const HOST = config.server.host;

const registerGracefulShutdown = (httpServer) => {
  let shuttingDown = false;
  const shutdown = async (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[JIVEXA Backend] Received ${signal}. Closing HTTP server and MongoDB connection gracefully...`);

    const forceTimer = setTimeout(() => {
      console.error('[JIVEXA Backend] Graceful shutdown timed out after 10s. Exiting.');
      process.exit(1);
    }, 10000);
    if (typeof forceTimer.unref === 'function') forceTimer.unref();

    await new Promise((resolve) => {
      if (httpServer && httpServer.listening) {
        httpServer.close(() => resolve());
      } else {
        resolve();
      }
    });

    await disconnectDB();
    clearTimeout(forceTimer);
    process.exit(0);
  };

  process.once('SIGTERM', () => void shutdown('SIGTERM'));
  process.once('SIGINT', () => void shutdown('SIGINT'));
};

const startServer = async () => {
  try {
    // 0. Ensure JWT_SECRET is configured
    if (!config.auth.jwtSecret) {
      console.error('[JIVEXA Backend] Fatal Error: JWT_SECRET environment variable is missing. A secure secret is required to sign and verify authentication tokens. Please configure JWT_SECRET in .env.');
      process.exit(1);
    }

    // 1. Connect to MongoDB BEFORE opening HTTP listener to avoid cold-start request buffering races
    if (isMongoConfigured()) {
      console.log(`[MongoDB] URI detected (${config.db.getMaskedUri()}). Establishing centralized pool before accepting HTTP traffic...`);
      await connectDB();
      if (!isDatabaseConnected()) {
        console.warn('[MongoDB] Initial connection unavailable; starting HTTP server with /api/health returning 503 and background reconnect active.');
      }
    } else {
      console.warn('[MongoDB] Database URI (MONGO_URI / MONGO_URL) is not set. Server starting in Local Resilient Standby mode.');
    }

    // 2. Start Express HTTP listener
    const listenCallback = () => {
      console.log(
        `[JIVEXA Backend] Production-Grade Auth Server running in ${
          config.server.nodeEnv
        } mode on http://localhost:${PORT} (dual-stack listening on port ${PORT})`
      );
    };

    const bindHost = HOST && HOST !== '0.0.0.0' ? HOST : undefined;
    const server = bindHost ? app.listen(PORT, bindHost, listenCallback) : app.listen(PORT, listenCallback);
    registerGracefulShutdown(server);

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `[JIVEXA Backend] Port ${PORT} is already in use by another process. Please terminate the existing process listening on port ${PORT}.`
        );
      } else {
        console.error('[JIVEXA Backend] Server error:', err.message);
      }
    });

    // 3. Post-startup Super Admin bootstrap & non-destructive identity sync
    try {
      const bootstrapRes = await initializeSuperAdmin();
      if (bootstrapRes.initialized) {
        console.log(`[JIVEXA Admin] Super Admin bootstrap ${bootstrapRes.action}.`);
      }
      if (isDatabaseConnected()) {
        const migReport = await runIdentityMigration({ dryRun: false });
        console.log(
          `[JIVEXA Migration] Atlas sync verified | patientsCreated=${migReport.patientsCreated} doctorsCreated=${migReport.doctorsCreated} ambiguous=${migReport.ambiguousRecords.length}`
        );
      }
    } catch (postErr) {
      console.warn('[JIVEXA Startup Post-Check Notice]:', postErr.message);
    }

    return server;
  } catch (error) {
    console.error('[JIVEXA Backend] Unexpected startup error:', error);
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
