const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const config = require('../config/env');
const { MongoDb, isDatabaseConnected } = require('../services/mongoDbService');
const { initializeSuperAdmin } = require('../services/adminBootstrapService');
const { isDoctorApproved, formatPublicDoctor, loadAllMergedDoctors, resolveDoctorRecord, adminVerifyDoctor } = require('./doctorController');
const { aiMetrics } = require('../services/aiService');
const { getGeminiFallbackTelemetry } = require('../services/medicalAi/geminiFallbackExecutor');
const { getIstDateKey, getDailyLimits } = require('../services/aiUsageService');
const { ADMIN_ROLES, ROLE_DEFINITIONS, getPermissionsForAdminRole } = require('../config/adminPermissions');
const { generateRoleId } = require('../services/otpService');
const { recordAuditLog } = require('../services/auditService');
const { getEmailDiagnostics } = require('../services/emailService');
const { parseUserAgent, getClientIp, getApproximateLocation } = require('../utils/deviceDetector');
const { checkDatabaseHealth } = require('../config/db');

// In-memory Admin login rate limiter (max 8 attempts per 15 min window per IP + email)
const adminLoginAttempts = new Map();
const ADMIN_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_ADMIN_LOGIN_ATTEMPTS_PER_WINDOW = 8;

const checkAdminLoginRateLimit = (key) => {
  const now = Date.now();
  const entries = (adminLoginAttempts.get(key) || []).filter((ts) => now - ts < ADMIN_LOGIN_WINDOW_MS);
  if (entries.length >= MAX_ADMIN_LOGIN_ATTEMPTS_PER_WINDOW) {
    return { allowed: false, retryAfterSeconds: Math.ceil((ADMIN_LOGIN_WINDOW_MS - (now - entries[0])) / 1000) };
  }
  entries.push(now);
  adminLoginAttempts.set(key, entries);
  return { allowed: true };
};

const clearAdminLoginRateLimit = (key) => {
  adminLoginAttempts.delete(key);
};

// Helper: Generate JWT matching authController format
const generateAdminToken = (user, sessionId = null) => {
  const secretKey = config.auth.jwtSecret;
  if (!secretKey) throw new Error('JWT secret key not configured');
  const payload = {
    id: String(user._id || user.id),
    email: user.email,
    role: 'ADMIN',
    adminRole: user.adminRole || ADMIN_ROLES.SUPER_ADMIN,
    name: user.name,
    roleId: user.roleId
  };
  if (sessionId) payload.sessionId = sessionId;
  return jwt.sign(payload, secretKey, { expiresIn: '7d' });
};

const getAdminCookieOptions = () => ({
  httpOnly: true,
  secure: config.server.isProduction,
  sameSite: config.server.isProduction ? 'none' : 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000
});

const getLocalTodayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// ==============================================================================
// 1. DEDICATED ADMIN AUTHENTICATION (Rate-Limited, Role-Verified, Audited)
// ==============================================================================
const adminLogin = async (req, res) => {
  try {
    const rawEmail = String(req.body?.email || '').trim().toLowerCase();
    const rawPassword = String(req.body?.password || '');

    if (!rawEmail || !rawPassword) {
      return res.status(400).json({
        success: false,
        error: 'Administrator email and password are required.'
      });
    }

    const clientIp = getClientIp(req) || 'unknown';
    const rateKey = `${clientIp}:${rawEmail}`;
    const rateCheck = checkAdminLoginRateLimit(rateKey);
    if (!rateCheck.allowed) {
      await recordAuditLog({
        actorId: rawEmail,
        actorRole: 'ADMIN',
        action: 'ADMIN_LOGIN_RATE_LIMITED',
        targetType: 'Auth',
        targetId: rawEmail,
        details: { retryAfterSeconds: rateCheck.retryAfterSeconds },
        req
      });
      return res.status(429).json({
        success: false,
        error: `Too many login attempts. Please wait ${Math.ceil(rateCheck.retryAfterSeconds / 60)} minutes before trying again.`
      });
    }

    const user = await MongoDb.users.findOne({ email: rawEmail });
    if (!user || user.role !== 'ADMIN') {
      await recordAuditLog({
        actorId: user ? String(user._id || user.id) : rawEmail,
        actorRole: user?.role || 'UNKNOWN',
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'User',
        targetId: user ? String(user._id || user.id) : rawEmail,
        details: { reason: user ? 'NON_ADMIN_ROLE' : 'USER_NOT_FOUND', email: rawEmail },
        req
      });
      return res.status(401).json({
        success: false,
        error: 'Invalid administrator credentials.'
      });
    }

    if (user.accountStatus === 'SUSPENDED') {
      await recordAuditLog({
        actorId: String(user._id || user.id),
        actorRole: 'ADMIN',
        action: 'SUSPENDED_ADMIN_LOGIN_BLOCKED',
        targetType: 'User',
        targetId: String(user._id || user.id),
        details: { email: rawEmail },
        req
      });
      return res.status(403).json({
        success: false,
        error: 'This administrator account has been suspended.'
      });
    }

    if (typeof user.isLocked === 'function' && user.isLocked()) {
      const remainingMins = Math.ceil((new Date(user.lockUntil).getTime() - Date.now()) / (60 * 1000));
      return res.status(423).json({
        success: false,
        error: `Administrator account temporarily locked due to failed attempts. Try again in ${remainingMins} minutes.`
      });
    }

    const isMatch = await user.matchPassword(rawPassword);
    if (!isMatch) {
      user.failedLoginAttempts = (user.failedLoginAttempts || 0) + 1;
      if (user.failedLoginAttempts >= 5) {
        user.lockUntil = new Date(Date.now() + 15 * 60 * 1000);
      }
      await user.save();
      await recordAuditLog({
        actorId: String(user._id || user.id),
        actorRole: 'ADMIN',
        action: user.failedLoginAttempts >= 5 ? 'ADMIN_LOGIN_LOCKED' : 'ADMIN_LOGIN_FAILED',
        targetType: 'User',
        targetId: String(user._id || user.id),
        details: { attempts: user.failedLoginAttempts },
        req
      });
      return res.status(user.failedLoginAttempts >= 5 ? 423 : 401).json({
        success: false,
        error: user.failedLoginAttempts >= 5
          ? 'Administrator account locked due to 5 failed attempts. Try again in 15 minutes.'
          : 'Invalid administrator credentials.'
      });
    }

    // Valid password
    clearAdminLoginRateLimit(rateKey);
    user.failedLoginAttempts = 0;
    user.lockUntil = null;
    if (!user.adminRole) user.adminRole = ADMIN_ROLES.SUPER_ADMIN;
    if (!user.roleId) user.roleId = generateRoleId('ADMIN');
    await user.save();

    let sessionId = null;
    try {
      sessionId = `sess_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;
      const ua = req.headers['user-agent'] || '';
      const parsedUa = parseUserAgent(ua);
      await MongoDb.sessions.create({
        sessionId,
        userId: String(user._id || user.id),
        device: parsedUa.formatted,
        browser: parsedUa.browser,
        os: parsedUa.os,
        deviceType: parsedUa.deviceType,
        ip: clientIp,
        location: getApproximateLocation(clientIp),
        userAgent: ua.slice(0, 500),
        isRevoked: false,
        createdAt: new Date(),
        lastActive: new Date(),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
      });
    } catch (_) {}

    await recordAuditLog({
      actorId: String(user._id || user.id),
      actorRole: 'ADMIN',
      action: 'ADMIN_LOGIN_SUCCESS',
      targetType: 'User',
      targetId: String(user._id || user.id),
      details: { adminRole: user.adminRole },
      req
    });

    const token = generateAdminToken(user, sessionId);
    res.cookie('admin_token', token, getAdminCookieOptions());

    const safeUser = user.toAuthJSON ? user.toAuthJSON() : user;
    safeUser.adminRole = user.adminRole || ADMIN_ROLES.SUPER_ADMIN;
    safeUser.adminPermissions = getPermissionsForAdminRole(safeUser.adminRole, user.adminPermissions);

    return res.status(200).json({
      success: true,
      message: 'Administrator authenticated successfully',
      token,
      sessionId,
      user: safeUser
    });
  } catch (error) {
    console.error('[Admin Login Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Authentication server error' });
  }
};

const adminGetMe = async (req, res) => {
  try {
    if (!req.user || String(req.user.role || '').toUpperCase() !== 'ADMIN') {
      return res.status(401).json({ success: false, error: 'Not authenticated as administrator' });
    }
    const safeUser = req.user.toAuthJSON ? req.user.toAuthJSON() : { ...req.user };
    safeUser.adminRole = req.user.adminRole || ADMIN_ROLES.SUPER_ADMIN;
    safeUser.adminPermissions = getPermissionsForAdminRole(safeUser.adminRole, req.user.adminPermissions);
    return res.status(200).json({ success: true, user: safeUser });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to load admin profile' });
  }
};

const adminLogout = async (req, res) => {
  try {
    const sessionId = req.currentSessionId || req.body?.sessionId;
    if (sessionId) {
      await MongoDb.sessions.updateOne({ sessionId }, { $set: { isRevoked: true } }).catch(() => {});
    }
    if (req.user) {
      await recordAuditLog({
        actorId: String(req.user._id || req.user.id),
        actorRole: 'ADMIN',
        action: 'ADMIN_LOGOUT',
        targetType: 'User',
        targetId: String(req.user._id || req.user.id),
        details: { sessionId: sessionId || null },
        req
      }).catch(() => {});
    }
    res.clearCookie('admin_token', {
      httpOnly: true,
      secure: config.server.isProduction,
      sameSite: config.server.isProduction ? 'none' : 'lax'
    });
    return res.status(200).json({ success: true, message: 'Administrator logged out successfully' });
  } catch (error) {
    return res.status(200).json({ success: true, message: 'Administrator session cleared' });
  }
};

const collectDatabaseTelemetry = async (preCheckedHealth = null) => {
  const checkedAt = new Date().toISOString();
  const dbHealth = preCheckedHealth || (await checkDatabaseHealth().catch(() => ({ connected: false, state: 'DISCONNECTED' })));
  const dbConnected = Boolean(dbHealth.connected);
  let collectionCount = null;
  const documentCounts = {};
  let storageStats = null;

  if (dbConnected && mongoose.connection.db) {
    try {
      const db = mongoose.connection.db;
      const rawCols = await db.listCollections().toArray();
      const colNames = rawCols.map((c) => c.name).filter((n) => !n.startsWith('system.')).sort();
      collectionCount = colNames.length;
      for (const name of colNames) {
        documentCounts[name] = await db.collection(name).countDocuments();
      }
      try {
        const rawStats = await db.stats();
        storageStats = {
          available: true,
          dataSizeBytes: Number.isFinite(rawStats.dataSize) ? rawStats.dataSize : null,
          storageSizeBytes: Number.isFinite(rawStats.storageSize) ? rawStats.storageSize : null,
          indexSizeBytes: Number.isFinite(rawStats.indexSize) ? rawStats.indexSize : null
        };
      } catch {
        storageStats = { available: false, status: 'Unavailable' };
      }
    } catch {
      storageStats = { available: false, status: 'Unavailable' };
    }
  } else {
    storageStats = { available: false, status: 'Unavailable' };
  }

  return {
    checkedAt,
    dbHealth,
    dbConnected,
    databaseState: dbHealth.state || (dbConnected ? 'CONNECTED' : 'DISCONNECTED'),
    databaseName: dbConnected ? (dbHealth.name || mongoose.connection.name || 'test') : 'Disconnected (Local Resilient Standby)',
    environment: config.server.nodeEnv,
    collectionCount,
    documentCounts,
    storageStats
  };
};

// One-time protected Super Admin Setup (disabled with 403 once any Admin exists or key mismatches)
const adminSetupSuperAdmin = async (req, res) => {
  try {
    const setupKey = String(process.env.ADMIN_SETUP_KEY || '').trim();
    const providedKey = String(req.headers['x-admin-setup-key'] || '').trim();
    if (!setupKey || !providedKey || providedKey !== setupKey) {
      return res.status(403).json({
        success: false,
        error: 'Initial admin setup endpoint is disabled or unauthorized.'
      });
    }

    const existingUsers = await MongoDb.users.find({});
    const existingAdmins = (existingUsers || []).filter((u) => String(u.role || '').toUpperCase() === 'ADMIN');
    if (existingAdmins.length > 0) {
      return res.status(403).json({
        success: false,
        error: 'Super Admin already initialized. Initial setup endpoint is permanently closed.'
      });
    }

    const email = String(req.body?.email || config.admin?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || config.admin?.password || '').trim();
    const name = String(req.body?.name || config.admin?.name || 'JIVEXA Super Admin').trim();

    const result = await initializeSuperAdmin({ email, password, name });
    if (!result.initialized) {
      return res.status(400).json({
        success: false,
        error: result.reason || 'Valid administrator credentials are required.'
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Super Admin initialized securely.',
      adminId: result.adminId
    });
  } catch (error) {
    console.error('[Admin Initial Setup Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to initialize Super Admin' });
  }
};

// ==============================================================================
// 2. ADMIN OVERVIEW & BACKEND HEALTH
// ==============================================================================
const buildAdminOverviewPayload = async () => {
  const todayStr = getLocalTodayStr();
  const todayIstKey = getIstDateKey();

  const [
    allUsers,
    allPatients,
    mergedDoctors,
    allAppts,
    allReports,
    allHealthIds,
    recentLogs,
    allUsageDocs,
    openTickets,
    dbHealth
  ] = await Promise.all([
    MongoDb.users.find({}),
    MongoDb.patients.find({}),
    loadAllMergedDoctors(),
    MongoDb.appointments.find({}),
    MongoDb.medicalReports.find({}),
    MongoDb.healthIds.find ? MongoDb.healthIds.find({}) : Promise.resolve([]),
    MongoDb.auditLogs.find({}),
    MongoDb.aiDailyUsage.find({}),
    MongoDb.supportTickets.find({}),
    checkDatabaseHealth().catch(() => ({ connected: false }))
  ]);

  const activeAccounts = (allUsers || []).filter((u) => u.accountStatus !== 'SUSPENDED' && u.isActive !== false).length;
  const suspendedAccounts = (allUsers || []).filter((u) => u.accountStatus === 'SUSPENDED' || u.isActive === false).length;
  const recentRegistrations = [...(allUsers || [])]
    .sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime())
    .slice(0, 10)
    .map((u) => ({
      id: String(u._id || u.id),
      userId: u.userId || String(u._id || u.id),
      name: u.fullName || u.name || 'User',
      email: u.normalizedEmail || u.email || '',
      role: u.role,
      roles: Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role],
      accountStatus: u.accountStatus || 'ACTIVE',
      createdAt: u.createdAt || null
    }));

  const patientUserIds = new Set(
    (allUsers || [])
      .filter((u) => {
        const roles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
        return roles.map((r) => String(r || '').toUpperCase()).includes('PATIENT');
      })
      .map((u) => String(u._id || u.id))
  );
  for (const p of allPatients || []) {
    if (p.userId) patientUserIds.add(String(p.userId));
  }

  const doctors = mergedDoctors || [];
  const pendingVerifications = doctors.filter((d) => {
    const s = String(d.verificationStatus || d.doctorVerification?.status || 'PENDING').toUpperCase();
    return s === 'PENDING' || s === 'INFO_REQUESTED';
  }).length;
  const rejectedDoctors = doctors.filter(
    (d) => String(d.verificationStatus || d.doctorVerification?.status || '').toUpperCase() === 'REJECTED'
  ).length;
  const approvedDoctors = doctors.filter(isDoctorApproved).length;
  const pendingAppts = (allAppts || []).filter((a) => a.status === 'Pending').length;
  const confirmedAppts = (allAppts || []).filter((a) => a.status === 'Confirmed').length;
  const todayAppts = (allAppts || []).filter((a) => String(a.date) === todayStr).length;
  const completedAppts = (allAppts || []).filter((a) => a.status === 'Completed').length;
  const rejectedAppts = (allAppts || []).filter((a) => a.status === 'Rejected').length;
  const cancelledAppts = (allAppts || []).filter((a) => a.status === 'Cancelled').length;

  const todayUsageDocs = (allUsageDocs || []).filter((d) => d.dateKey === todayIstKey);
  const dbAiToday = todayUsageDocs.reduce(
    (sum, d) => sum + (d.reportAnalysesCount || 0) + (d.chatbotRequestsCount || 0) + (d.reportChatRequestsCount || 0),
    0
  );
  const dbAiTotal = (allUsageDocs || []).reduce(
    (sum, d) => sum + (d.reportAnalysesCount || 0) + (d.chatbotRequestsCount || 0) + (d.reportChatRequestsCount || 0),
    0
  );
  const fallbackTelemetry = getGeminiFallbackTelemetry();
  const dbTelemetry = await collectDatabaseTelemetry(dbHealth);
  const totalAiRequests = Math.max(dbAiTotal, aiMetrics.totalRequests + fallbackTelemetry.totalExecutions);
  const dailyAiUsage = Math.max(dbAiToday, fallbackTelemetry.totalExecutions);
  const totalMedicalReports = (allReports || []).length;
  const totalHealthRecords = (allReports || []).length + (allHealthIds || []).length;

  return {
    totalUsers: (allUsers || []).length,
    totalRegisteredUsers: (allUsers || []).length,
    activeAccounts,
    suspendedAccounts,
    recentRegistrations,
    totalPatients: patientUserIds.size,
    totalDoctors: doctors.length,
    approvedDoctors,
    pendingDoctorVerifications: pendingVerifications,
    pendingDoctorApprovals: pendingVerifications,
    rejectedDoctors,
    totalAppointments: (allAppts || []).length,
    pendingAppointments: pendingAppts,
    todayAppointments: todayAppts,
    completedAppointments: completedAppts,
    cancelledAppointments: cancelledAppts,
    totalMedicalReports,
    totalHealthRecords,
    aiRequestsToday: dailyAiUsage,
    dailyAiUsage,
    aiRequestsTotal: totalAiRequests,
    totalAiRequests,
    openSupportTickets: (openTickets || []).filter((t) => ['OPEN', 'IN_PROGRESS'].includes(t.status)).length,
    collections: {
      users: (allUsers || []).length,
      patients: (allPatients || []).length,
      doctors: doctors.filter((d) => Boolean(d.doctorProfileId)).length,
      appointments: (allAppts || []).length,
      medicalReports: totalMedicalReports,
      healthRecords: totalHealthRecords,
      auditLogs: (recentLogs || []).length
    },
    backendHealth: {
      status: dbTelemetry.dbConnected ? 'HEALTHY' : 'DISCONNECTED',
      backendApiStatus: 'HEALTHY',
      dbConnected: dbTelemetry.dbConnected,
      databaseState: dbTelemetry.databaseState,
      databaseName: dbTelemetry.databaseName,
      environment: dbTelemetry.environment,
      collectionCount: dbTelemetry.collectionCount,
      documentCounts: dbTelemetry.documentCounts,
      storageStats: dbTelemetry.storageStats,
      lastCheckedAt: dbTelemetry.checkedAt,
      databaseMessage: dbHealth.message || (dbTelemetry.dbConnected ? 'MongoDB Atlas connected and responsive' : 'MongoDB Atlas disconnected'),
      database: dbTelemetry.dbConnected ? `MongoDB Atlas (${dbTelemetry.databaseName})` : 'Disconnected (Local Resilient Standby)',
      uptimeSeconds: Math.round(process.uptime()),
      geminiConfigured: config.chatbotAi.isConfigured() || config.reportAi.isConfigured(),
      primaryModel: fallbackTelemetry.primaryModel,
      fallbackModel: fallbackTelemetry.fallbackModel
    },
    appointmentsBreakdown: {
      pending: pendingAppts,
      confirmed: confirmedAppts,
      completed: completedAppts,
      rejected: rejectedAppts,
      cancelled: cancelledAppts
    },
    recentActivity: (recentLogs || []).slice(0, 15)
  };
};

const getAdminOverview = async (req, res) => {
  try {
    const overview = await buildAdminOverviewPayload();
    return res.status(200).json({
      success: true,
      overview,
      stats: overview
    });
  } catch (error) {
    console.error('[Admin Overview Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load admin overview' });
  }
};

const computeDatabaseIntegrityDiagnostics = async () => {
  const [allUsers, allPatients, allDoctors] = await Promise.all([
    MongoDb.users.find({}),
    MongoDb.patients.find({}),
    MongoDb.doctors.find({})
  ]);
  const usersList = allUsers || [];
  const patientsList = allPatients || [];
  const doctorsList = allDoctors || [];

  const userIdsSet = new Set(usersList.map((u) => String(u._id || u.id)));
  const patUserIdSet = new Set(patientsList.map((p) => String(p.userId)));
  const docUserIdSet = new Set(doctorsList.map((d) => String(d.userId)));

  const emailBuckets = new Map();
  let missingPatientProfiles = 0;
  let missingDoctorProfiles = 0;

  for (const u of usersList) {
    const uid = String(u._id || u.id);
    const normEmail = String(u.normalizedEmail || u.email || '').trim().toLowerCase();
    if (normEmail) {
      if (!emailBuckets.has(normEmail)) emailBuckets.set(normEmail, []);
      emailBuckets.get(normEmail).push(u.userId || uid);
    }
    const uRoles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles.map((r) => String(r).toUpperCase()) : [String(u.role || '').toUpperCase()];
    if (uRoles.includes('PATIENT') && !patUserIdSet.has(uid)) missingPatientProfiles++;
    if (uRoles.includes('DOCTOR') && !docUserIdSet.has(uid)) missingDoctorProfiles++;
  }

  const duplicateEmailConflictsList = [...emailBuckets.entries()]
    .filter(([, ids]) => ids.length > 1)
    .map(([email, userIds]) => ({ email, count: userIds.length, userIds }));

  const orphanPatients = patientsList.filter((p) => !userIdsSet.has(String(p.userId))).length;
  const orphanDoctors = doctorsList.filter((d) => !userIdsSet.has(String(d.userId))).length;

  return {
    userCount: usersList.length,
    patientProfileCount: patientsList.length,
    doctorProfileCount: doctorsList.length,
    duplicateEmailConflicts: duplicateEmailConflictsList.length,
    duplicateEmailConflictsList,
    missingProfileReferences: missingPatientProfiles + missingDoctorProfiles,
    missingPatientProfiles,
    missingDoctorProfiles,
    invalidUserReferences: orphanPatients + orphanDoctors,
    orphanPatients,
    orphanDoctors
  };
};

const getAdminDatabaseHealth = async (req, res) => {
  try {
    const [telemetry, integrity] = await Promise.all([
      collectDatabaseTelemetry(),
      computeDatabaseIntegrityDiagnostics()
    ]);
    return res.status(200).json({
      success: true,
      health: {
        status: telemetry.dbConnected ? 'HEALTHY' : 'DISCONNECTED',
        backendApiStatus: 'HEALTHY',
        databaseConnected: telemetry.dbConnected,
        databaseStatus: telemetry.databaseState,
        databaseName: telemetry.databaseName,
        environment: telemetry.environment,
        collectionCount: telemetry.collectionCount,
        documentCounts: telemetry.documentCounts,
        storageStats: telemetry.storageStats,
        ...integrity,
        emailService: getEmailDiagnostics(),
        lastCheckedAt: telemetry.checkedAt,
        uptimeSeconds: Math.round(process.uptime()),
        message: telemetry.dbHealth.message || (telemetry.dbConnected ? 'MongoDB Atlas connected and responsive' : 'MongoDB disconnected')
      }
    });
  } catch (error) {
    console.error('[Admin Health Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to verify database health' });
  }
};

// ==============================================================================
// 3. PATIENT MANAGEMENT
// ==============================================================================
const listPatients = async (req, res) => {
  try {
    const { search = '', status = 'ALL' } = req.query;
    const [allUsers, patientProfiles, allAppts, allHealthIds] = await Promise.all([
      MongoDb.users.find({}),
      MongoDb.patients.find({}),
      MongoDb.appointments.find({}),
      MongoDb.healthIds.find ? MongoDb.healthIds.find({}) : Promise.resolve([])
    ]);

    const patientUsers = (allUsers || []).filter((u) => {
      const roles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
      return roles.map((r) => String(r || '').toUpperCase()).includes('PATIENT');
    });
    const profileByUserId = new Map((patientProfiles || []).map((p) => [String(p.userId), p]));

    const jhidSet = new Set((allHealthIds || []).map((h) => String(h.userId)));
    const q = String(search || '').trim().toLowerCase();

    const patients = patientUsers
      .map((u) => {
        const id = String(u._id || u.id);
        const prof = profileByUserId.get(id);
        const appts = (allAppts || []).filter((a) => String(a.patientId) === id || String(a.patientUserId) === id);
        return {
          id,
          userId: id,
          patientProfileId: prof ? String(prof._id || prof.id) : null,
          patientId: prof?.patientId || u.roleId || '',
          roleId: u.roleId || '',
          name: prof?.fullName || u.name,
          fullName: prof?.fullName || u.fullName || u.name,
          email: prof?.email || u.email,
          phone: prof?.phone || u.phone || '',
          age: prof?.medicalProfile?.age ?? u.age ?? null,
          dateOfBirth: prof?.dateOfBirth || u.dob || '',
          gender: prof?.gender || u.gender || '',
          bloodGroup: prof?.bloodGroup || '',
          allergies: prof?.allergies || [],
          healthId: prof?.healthId || u.healthId || '',
          jhidVerified: Boolean(prof?.healthId || u.healthId || jhidSet.has(id)),
          accountStatus: u.accountStatus || 'ACTIVE',
          status: u.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
          appointmentsCount: appts.length,
          createdAt: u.createdAt
        };
      })
      .filter((p) => {
        if (status !== 'ALL' && p.status.toUpperCase() !== String(status).toUpperCase()) return false;
        if (q) {
          const hay = [p.name, p.email, p.phone, p.healthId, p.roleId].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return res.status(200).json({ success: true, count: patients.length, patients });
  } catch (error) {
    console.error('[Admin List Patients Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load patients list' });
  }
};

const getPatientDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await MongoDb.users.findById(id);
    if (!user || user.role !== 'PATIENT') {
      return res.status(404).json({ success: false, error: 'Patient account not found' });
    }

    const [appts, reportsMetadata] = await Promise.all([
      MongoDb.appointments.find({ patientId: String(id) }),
      MongoDb.medicalReports.find({ patientId: String(id) })
    ]);

    return res.status(200).json({
      success: true,
      patient: {
        id: String(user._id || user.id),
        roleId: user.roleId || '',
        name: user.name,
        email: user.email,
        phone: user.phone || '',
        age: user.age ?? null,
        dob: user.dob || '',
        gender: user.gender || '',
        address: user.address || '',
        healthId: user.healthId || '',
        accountStatus: user.accountStatus || 'ACTIVE',
        status: user.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
        createdAt: user.createdAt,
        // Privacy guardrail: only return metadata counts, never unrestricted raw medical contents
        reportsCount: reportsMetadata.length
      },
      appointments: (appts || []).map((a) => (a.toJSON ? a.toJSON() : a))
    });
  } catch (error) {
    console.error('[Admin Get Patient Detail Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load patient details' });
  }
};

const updatePatientStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const nextRaw = String(req.body?.status || '').toUpperCase();
    const reason = String(req.body?.reason || '').trim();
    if (!['ACTIVE', 'SUSPENDED'].includes(nextRaw)) {
      return res.status(400).json({ success: false, error: 'Status must be ACTIVE or SUSPENDED' });
    }

    const patient = await MongoDb.users.findById(id);
    if (!patient || patient.role !== 'PATIENT') {
      return res.status(404).json({ success: false, error: 'Patient account not found' });
    }

    patient.accountStatus = nextRaw;
    await patient.save();

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'ADMIN_PATIENT_STATUS_UPDATED',
      targetType: 'User',
      targetId: String(id),
      details: { accountStatus: nextRaw, reason },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Patient account updated to ${nextRaw}`,
      patient: {
        id: String(patient._id || patient.id),
        name: patient.name,
        email: patient.email,
        accountStatus: patient.accountStatus,
        status: nextRaw === 'SUSPENDED' ? 'Suspended' : 'Active'
      }
    });
  } catch (error) {
    console.error('[Admin Update Patient Status Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to update patient status' });
  }
};

// ==============================================================================
// 4. DOCTOR MANAGEMENT & ENHANCED VERIFICATION DETAIL
// ==============================================================================
const listDoctorsAdminDetailed = async (req, res) => {
  try {
    const [doctors, allAppts] = await Promise.all([
      loadAllMergedDoctors(),
      MongoDb.appointments.find({})
    ]);

    const list = (doctors || []).map((d) => {
      const id = String(d._id || d.id);
      const docAppts = (allAppts || []).filter((a) => String(a.doctorId) === id || String(a.doctorUserId) === id);
      return {
        ...formatPublicDoctor(d),
        email: d.email,
        phone: d.phone || '',
        accountStatus: d.accountStatus || 'PENDING_VERIFICATION',
        status: d.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
        doctorVerification: d.doctorVerification || { status: d.verificationStatus || 'PENDING' },
        appointmentsCount: docAppts.length,
        createdAt: d.createdAt
      };
    });

    return res.status(200).json({ success: true, count: list.length, doctors: list });
  } catch (error) {
    console.error('[Admin Detailed Doctors Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load doctors' });
  }
};

const getDoctorDetailAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { docUser, merged } = await resolveDoctorRecord(id);
    if (!docUser || !merged) {
      return res.status(404).json({ success: false, error: 'Doctor account not found' });
    }

    const uid = String(docUser._id || docUser.id);
    const appts = await MongoDb.appointments.find({ doctorId: uid });

    return res.status(200).json({
      success: true,
      doctor: {
        ...formatPublicDoctor(merged),
        email: merged.email,
        phone: merged.phone || '',
        accountStatus: merged.accountStatus || 'PENDING_VERIFICATION',
        status: merged.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
        doctorVerification: merged.doctorVerification || { status: merged.verificationStatus || 'PENDING' },
        createdAt: merged.createdAt
      },
      appointments: (appts || []).map((a) => (a.toJSON ? a.toJSON() : a))
    });
  } catch (error) {
    console.error('[Admin Doctor Detail Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load doctor details' });
  }
};

const listPendingDoctorsAdmin = async (req, res) => {
  try {
    const [doctors, allAppts] = await Promise.all([
      loadAllMergedDoctors(),
      MongoDb.appointments.find({})
    ]);

    const pending = (doctors || [])
      .filter((d) => {
        const st = String(d.verificationStatus || d.doctorVerification?.status || 'PENDING').toUpperCase();
        return st === 'PENDING' || st === 'INFO_REQUESTED';
      })
      .map((d) => {
        const id = String(d._id || d.id);
        const docAppts = (allAppts || []).filter((a) => String(a.doctorId) === id || String(a.doctorUserId) === id);
        return {
          ...formatPublicDoctor(d),
          email: d.email,
          phone: d.phone || '',
          accountStatus: d.accountStatus || 'PENDING_VERIFICATION',
          status: d.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
          doctorVerification: d.doctorVerification || { status: d.verificationStatus || 'PENDING' },
          appointmentsCount: docAppts.length,
          createdAt: d.createdAt
        };
      });

    return res.status(200).json({ success: true, count: pending.length, doctors: pending });
  } catch (error) {
    console.error('[Admin Pending Doctors Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load pending doctors' });
  }
};

const approveDoctorAdmin = (req, res) => {
  req.body = { ...(req.body || {}), status: 'APPROVED' };
  return adminVerifyDoctor(req, res);
};

const rejectDoctorAdmin = (req, res) => {
  const reason = String(req.body?.reason || req.body?.notes || '').trim();
  if (!reason) {
    return res.status(400).json({
      success: false,
      error: 'A rejection reason is required.'
    });
  }
  req.body = { ...(req.body || {}), status: 'REJECTED', notes: reason };
  return adminVerifyDoctor(req, res);
};

const listMedicalReportsMetadataAdmin = async (req, res) => {
  try {
    const allReports = await MongoDb.medicalReports.find({});
    const metadataList = (allReports || []).map((r) => ({
      id: String(r._id || r.id),
      patientId: String(r.patientId || ''),
      patientName: r.patientName || 'Patient',
      reportTitle: r.reportTitle || r.fileName || 'Medical Document',
      fileName: r.fileName || '',
      reportDate: r.reportDate || '',
      healthScore: r.healthScore ?? null,
      scoreStatus: r.scoreStatus || 'Pending Review',
      aiStatus: r.aiStatus || '',
      sharedDoctorCount: Array.isArray(r.sharedWithDoctors) ? r.sharedWithDoctors.length : 0,
      createdAt: r.createdAt
    }));

    return res.status(200).json({
      success: true,
      count: metadataList.length,
      privacyNote: 'Metadata only — raw clinical parameters and lab summaries remain isolated to patient & consented doctors.',
      reports: metadataList
    });
  } catch (error) {
    console.error('[Admin Reports Metadata Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load medical reports metadata' });
  }
};

const updateDoctorStatusAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const nextRaw = String(req.body?.status || '').toUpperCase();
    const reason = String(req.body?.reason || '').trim();
    if (!['ACTIVE', 'SUSPENDED'].includes(nextRaw)) {
      return res.status(400).json({ success: false, error: 'Status must be ACTIVE or SUSPENDED' });
    }

    const doc = await MongoDb.users.findById(id);
    const docRoles = doc && Array.isArray(doc.roles) && doc.roles.length > 0 ? doc.roles : (doc ? [doc.role] : []);
    if (!doc || !docRoles.map((r) => String(r || '').toUpperCase()).includes('DOCTOR')) {
      return res.status(404).json({ success: false, error: 'Doctor account not found' });
    }

    if (nextRaw === 'SUSPENDED') {
      doc.accountStatus = 'SUSPENDED';
    } else {
      doc.accountStatus = doc.doctorVerification?.status === 'APPROVED' ? 'VERIFIED' : 'PENDING_VERIFICATION';
    }
    await doc.save();

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'ADMIN_DOCTOR_STATUS_UPDATED',
      targetType: 'User',
      targetId: String(id),
      details: { accountStatus: doc.accountStatus, reason },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Doctor account updated to ${doc.accountStatus}`,
      doctor: {
        id: String(doc._id || doc.id),
        name: doc.name,
        accountStatus: doc.accountStatus,
        status: doc.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active'
      }
    });
  } catch (error) {
    console.error('[Admin Update Doctor Status Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to update doctor status' });
  }
};

// ==============================================================================
// 5. APPOINTMENT MANAGEMENT
// ==============================================================================
const listAppointmentsAdmin = async (req, res) => {
  try {
    const { doctorId = '', patientId = '', date = '', status = 'ALL', search = '' } = req.query;
    const allAppts = await MongoDb.appointments.find({});
    const q = String(search || '').trim().toLowerCase();

    const filtered = (allAppts || [])
      .map((a) => (a.toJSON ? a.toJSON() : a))
      .filter((a) => {
        if (doctorId && String(a.doctorId) !== String(doctorId)) return false;
        if (patientId && String(a.patientId) !== String(patientId)) return false;
        if (date && String(a.date) !== String(date)) return false;
        if (status && status !== 'ALL' && String(a.status).toLowerCase() !== String(status).toLowerCase()) return false;
        if (q) {
          const hay = [a.patientName, a.doctorName, a.doctorSpecialty, a.clinicName, a.reason, a.id || a._id].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return res.status(200).json({ success: true, count: filtered.length, appointments: filtered });
  } catch (error) {
    console.error('[Admin List Appointments Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load appointments' });
  }
};

const getAppointmentDetailAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const appt = await MongoDb.appointments.findById(id);
    if (!appt) {
      return res.status(404).json({ success: false, error: 'Appointment not found' });
    }
    const logs = await MongoDb.auditLogs.find({ targetId: String(id) });
    return res.status(200).json({
      success: true,
      appointment: appt.toJSON ? appt.toJSON() : appt,
      auditHistory: logs || []
    });
  } catch (error) {
    console.error('[Admin Appointment Detail Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load appointment details' });
  }
};

// ==============================================================================
// 6. HEALTH RECORDS OVERSIGHT (Strict Privacy — Metadata & Consent Only)
// ==============================================================================
const getHealthRecordsOversight = async (req, res) => {
  try {
    const [allReports, allLogs] = await Promise.all([
      MongoDb.medicalReports.find({}),
      MongoDb.auditLogs.find({})
    ]);

    const sharingActivity = [];
    for (const r of allReports || []) {
      const sharedList = Array.isArray(r.sharedWithDoctors) ? r.sharedWithDoctors : [];
      for (const s of sharedList) {
        sharingActivity.push({
          reportId: String(r._id || r.id),
          reportTitle: r.reportTitle || r.fileName || 'Medical Document',
          patientId: String(r.patientId),
          patientName: r.patientName || 'Patient',
          doctorId: String(s.doctorId),
          doctorName: s.doctorName || 'Doctor',
          sharedAt: s.sharedAt || r.createdAt,
          reviewStatus: s.reviewStatus || 'Pending Review'
        });
      }
    }

    const consentAuditLogs = (allLogs || []).filter((l) =>
      ['CONSENT_UPDATED', 'REPORT_SHARED', 'REPORT_REVOKED', 'APPOINTMENT_BOOKED'].includes(l.action)
    );

    const unauthorizedAccessAlerts = (allLogs || []).filter((l) =>
      [
        'REPORT_OVERWRITE_FORBIDDEN',
        'REPORT_ACCESS_DENIED',
        'ADMIN_LOGIN_FAILED',
        'ADMIN_LOGIN_LOCKED',
        'ADMIN_LOGIN_RATE_LIMITED',
        'SUSPENDED_LOGIN_BLOCKED',
        'SUSPENDED_ADMIN_LOGIN_BLOCKED'
      ].includes(l.action) || String(l.action).includes('FORBIDDEN') || String(l.action).includes('DENIED')
    );

    return res.status(200).json({
      success: true,
      oversight: {
        privacyPolicyNotice: 'Strict Patient Privacy Enforced: Administrators monitor consent events and access alerts only. Raw patient medical report contents and lab values are never exposed.',
        totalReportsCount: (allReports || []).length,
        activeConsentedSharesCount: sharingActivity.length,
        unauthorizedAlertsCount: unauthorizedAccessAlerts.length,
        sharingActivity: sharingActivity.slice(0, 100),
        consentAuditLogs: consentAuditLogs.slice(0, 50),
        unauthorizedAccessAlerts: unauthorizedAccessAlerts.slice(0, 50)
      }
    });
  } catch (error) {
    console.error('[Admin Health Records Oversight Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load health records oversight' });
  }
};

// ==============================================================================
// 7. AI & GEMINI API MONITORING (Zero Secret Leakage)
// ==============================================================================
const getAiMonitoring = async (req, res) => {
  try {
    const todayIst = getIstDateKey();
    const [usageDocs, dbHealth] = await Promise.all([
      MongoDb.aiDailyUsage.find({}),
      checkDatabaseHealth().catch(() => ({ connected: false }))
    ]);

    const todayDocs = (usageDocs || []).filter((d) => d.dateKey === todayIst);
    const aggregateToday = todayDocs.reduce(
      (acc, doc) => {
        acc.reportAnalyses += doc.reportAnalysesCount || 0;
        acc.chatbotRequests += doc.chatbotRequestsCount || 0;
        acc.reportChatRequests += doc.reportChatRequestsCount || 0;
        acc.promptTokens += doc.tokens?.promptTokens || 0;
        acc.candidateTokens += doc.tokens?.candidateTokens || 0;
        acc.totalTokens += doc.tokens?.totalTokens || 0;
        return acc;
      },
      { reportAnalyses: 0, chatbotRequests: 0, reportChatRequests: 0, promptTokens: 0, candidateTokens: 0, totalTokens: 0 }
    );

    const fallbackTelemetry = getGeminiFallbackTelemetry();
    const limits = getDailyLimits();
    const chatbotKeyActive = config.chatbotAi.isConfigured();
    const reportKeyActive = config.reportAi.isConfigured();
    const dbConnected = Boolean(dbHealth.connected);
    const hasRecentQuotaIssues = fallbackTelemetry.quotaErrors > 0 && fallbackTelemetry.fallbackActivations > fallbackTelemetry.fallbackSuccesses;

    const resolveAiHealth = (configured) => {
      if (!configured) return 'UNAVAILABLE';
      if (hasRecentQuotaIssues || fallbackTelemetry.nonQuotaErrors > 0) return 'DEGRADED';
      return 'OPERATIONAL';
    };

    return res.status(200).json({
      success: true,
      monitoring: {
        serviceStatus: {
          chatbotConfigured: chatbotKeyActive,
          reportAnalyzerConfigured: reportKeyActive,
          geminiApiStatus: resolveAiHealth(chatbotKeyActive || reportKeyActive),
          aiChatbotStatus: resolveAiHealth(chatbotKeyActive),
          aiReportAnalyzerStatus: resolveAiHealth(reportKeyActive),
          backendHealthStatus: dbConnected ? 'OPERATIONAL' : 'DEGRADED',
          databaseStatus: dbConnected ? 'CONNECTED' : 'DISCONNECTED',
          resilientModeActive: !dbConnected,
          databaseMessage: dbHealth.message || (dbConnected ? 'MongoDB Atlas connected' : 'Running in Local Resilient Storage (Atlas Standby)'),
          primaryModel: fallbackTelemetry.primaryModel,
          fallbackModel: fallbackTelemetry.fallbackModel,
          lastModelUsed: fallbackTelemetry.lastModelUsed,
          databaseConnected: dbConnected,
          uptimeSeconds: Math.round(process.uptime())
        },
        liveMetrics: {
          totalRequests: aiMetrics.totalRequests + fallbackTelemetry.totalExecutions,
          geminiSuccesses: aiMetrics.geminiSuccesses + fallbackTelemetry.primarySuccesses + fallbackTelemetry.fallbackSuccesses,
          emergencyDetections: aiMetrics.emergencyDetections,
          refusedOffTopic: aiMetrics.refusedOffTopic,
          ambiguousQueries: aiMetrics.ambiguousQueries,
          backendErrors: aiMetrics.errors + fallbackTelemetry.nonQuotaErrors,
          quotaErrors: fallbackTelemetry.quotaErrors,
          fallbackActivations: fallbackTelemetry.fallbackActivations,
          fallbackSuccesses: fallbackTelemetry.fallbackSuccesses,
          lastFallbackAt: fallbackTelemetry.lastFallbackAt,
          lastQuotaErrorAt: fallbackTelemetry.lastQuotaErrorAt,
          avgLatencyMs: fallbackTelemetry.avgLatencyMs
        },
        todayIstDate: todayIst,
        todayUsage: aggregateToday,
        dailyLimits: limits,
        recentErrors: fallbackTelemetry.recentErrors
      }
    });
  } catch (error) {
    console.error('[Admin AI Monitoring Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load AI monitoring telemetry' });
  }
};

// ==============================================================================
// 8. SUPPORT & COMPLAINTS
// ==============================================================================
const listSupportTicketsAdmin = async (req, res) => {
  try {
    const { status = 'ALL', userRole = 'ALL', priority = 'ALL', search = '' } = req.query;
    const tickets = await MongoDb.supportTickets.find({});
    const q = String(search || '').trim().toLowerCase();

    const filtered = (tickets || [])
      .map((t) => (t.toJSON ? t.toJSON() : t))
      .filter((t) => {
        if (status !== 'ALL' && t.status !== status) return false;
        if (userRole !== 'ALL' && t.userRole !== userRole) return false;
        if (priority !== 'ALL' && t.priority !== priority) return false;
        if (q) {
          const hay = [t.ticketNumber, t.subject, t.description, t.userName, t.userEmail, t.category].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return res.status(200).json({ success: true, count: filtered.length, tickets: filtered });
  } catch (error) {
    console.error('[Admin Support List Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load support tickets' });
  }
};

const respondSupportTicketAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, adminResponse } = req.body;
    const allowedStatuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];

    const ticket = await MongoDb.supportTickets.findById(id);
    if (!ticket) {
      return res.status(404).json({ success: false, error: 'Support ticket not found' });
    }

    const updates = {};
    if (status) {
      const nextSt = String(status).toUpperCase();
      if (!allowedStatuses.includes(nextSt)) {
        return res.status(400).json({ success: false, error: 'Invalid ticket status' });
      }
      updates.status = nextSt;
    }
    if (adminResponse !== undefined) {
      updates.adminResponse = String(adminResponse).trim();
      updates.respondedBy = String(req.user.name || req.user.email || 'Admin');
      updates.respondedAt = new Date();
    }

    const updated = await MongoDb.supportTickets.findOneAndUpdate({ _id: String(id) }, { $set: updates });

    await MongoDb.platformNotifications.create({
      title: `Support Ticket Update (${ticket.ticketNumber || id})`,
      message: updates.adminResponse || `Your support ticket status was updated to ${updates.status || ticket.status}.`,
      type: 'ANNOUNCEMENT',
      targetAudience: 'USER',
      targetUserId: String(ticket.userId),
      createdBy: String(req.user._id || req.user.id)
    }).catch(() => {});

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'SUPPORT_TICKET_UPDATED',
      targetType: 'SupportTicket',
      targetId: String(id),
      details: updates,
      req
    });

    return res.status(200).json({ success: true, ticket: updated });
  } catch (error) {
    console.error('[Admin Respond Ticket Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to update support ticket' });
  }
};

// Patient / Doctor Support Ticket Submission
const createUserSupportTicket = async (req, res) => {
  try {
    const { category = 'Other', subject, description, priority = 'MEDIUM' } = req.body;
    if (!subject || !description) {
      return res.status(400).json({ success: false, error: 'Subject and description are required' });
    }

    const ticket = await MongoDb.supportTickets.create({
      userId: String(req.user._id || req.user.id),
      userName: req.user.name || 'User',
      userEmail: req.user.email || '',
      userRole: req.user.role || 'PATIENT',
      category,
      subject: String(subject).trim(),
      description: String(description).trim(),
      priority: ['LOW', 'MEDIUM', 'HIGH', 'URGENT'].includes(String(priority).toUpperCase())
        ? String(priority).toUpperCase()
        : 'MEDIUM',
      status: 'OPEN'
    });

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: req.user.role || 'PATIENT',
      action: 'SUPPORT_TICKET_CREATED',
      targetType: 'SupportTicket',
      targetId: String(ticket._id || ticket.id),
      details: { category, subject },
      req
    });

    return res.status(201).json({ success: true, ticket });
  } catch (error) {
    console.error('[Create Support Ticket Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to create support ticket' });
  }
};

const getMySupportTickets = async (req, res) => {
  try {
    const userId = String(req.user._id || req.user.id);
    const tickets = await MongoDb.supportTickets.find({ userId });
    return res.status(200).json({ success: true, tickets });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to load support tickets' });
  }
};

// ==============================================================================
// 9. NOTIFICATIONS
// ==============================================================================
const listPlatformNotificationsAdmin = async (req, res) => {
  try {
    const notifications = await MongoDb.platformNotifications.find({});
    return res.status(200).json({
      success: true,
      count: (notifications || []).length,
      notifications: (notifications || []).map((n) => (n.toJSON ? n.toJSON() : n))
    });
  } catch (error) {
    console.error('[Admin List Notifications Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load notifications' });
  }
};

const createPlatformNotificationAdmin = async (req, res) => {
  try {
    const { title, message, type = 'ANNOUNCEMENT', targetAudience = 'ALL' } = req.body;
    if (!title || !message) {
      return res.status(400).json({ success: false, error: 'Title and message are required' });
    }

    const notif = await MongoDb.platformNotifications.create({
      title: String(title).trim(),
      message: String(message).trim(),
      type: ['ANNOUNCEMENT', 'MAINTENANCE', 'VERIFICATION', 'ALERT'].includes(String(type).toUpperCase())
        ? String(type).toUpperCase()
        : 'ANNOUNCEMENT',
      targetAudience: ['ALL', 'PATIENTS', 'DOCTORS', 'ADMINS', 'USER'].includes(String(targetAudience).toUpperCase())
        ? String(targetAudience).toUpperCase()
        : 'ALL',
      createdBy: String(req.user._id || req.user.id),
      isRead: false,
      active: true
    });

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'PLATFORM_NOTIFICATION_CREATED',
      targetType: 'PlatformNotification',
      targetId: String(notif._id || notif.id),
      details: { type: notif.type, targetAudience: notif.targetAudience, title: notif.title },
      req
    });

    return res.status(201).json({ success: true, notification: notif });
  } catch (error) {
    console.error('[Admin Create Notification Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to create notification' });
  }
};

const markNotificationReadAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await MongoDb.platformNotifications.findOneAndUpdate(
      { _id: String(id) },
      { $set: { isRead: true } }
    );
    if (!updated) {
      return res.status(404).json({ success: false, error: 'Notification not found' });
    }
    return res.status(200).json({ success: true, notification: updated });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to update notification' });
  }
};

const deleteNotificationAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await MongoDb.platformNotifications.deleteOne({ _id: String(id) });
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Notification not found' });
    }
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to delete notification' });
  }
};

// ==============================================================================
// 10. REPORTS & ANALYTICS
// ==============================================================================
const getAdminAnalytics = async (req, res) => {
  try {
    const [users, appts, usageDocs, tickets] = await Promise.all([
      MongoDb.users.find({}),
      MongoDb.appointments.find({}),
      MongoDb.aiDailyUsage.find({}),
      MongoDb.supportTickets.find({})
    ]);

    // Monthly & daily buckets from actual timestamps
    const userGrowthByMonth = {};
    const doctorSpecs = {};
    for (const u of users || []) {
      const monthKey = u.createdAt ? new Date(u.createdAt).toISOString().slice(0, 7) : new Date().toISOString().slice(0, 7);
      if (!userGrowthByMonth[monthKey]) {
        userGrowthByMonth[monthKey] = { month: monthKey, patients: 0, doctors: 0, total: 0 };
      }
      if (u.role === 'PATIENT') userGrowthByMonth[monthKey].patients++;
      if (u.role === 'DOCTOR') {
        userGrowthByMonth[monthKey].doctors++;
        const spec = u.professionalDetails?.specialization || 'General Physician';
        doctorSpecs[spec] = (doctorSpecs[spec] || 0) + 1;
      }
      userGrowthByMonth[monthKey].total++;
    }

    const appointmentsByDate = {};
    for (const a of appts || []) {
      const dKey = a.date || 'Unknown';
      appointmentsByDate[dKey] = (appointmentsByDate[dKey] || 0) + 1;
    }

    const aiTrendByDate = {};
    for (const d of usageDocs || []) {
      const dk = d.dateKey || 'Unknown';
      if (!aiTrendByDate[dk]) {
        aiTrendByDate[dk] = { dateKey: dk, reports: 0, chats: 0, totalRequests: 0, tokens: 0 };
      }
      aiTrendByDate[dk].reports += d.reportAnalysesCount || 0;
      aiTrendByDate[dk].chats += (d.chatbotRequestsCount || 0) + (d.reportChatRequestsCount || 0);
      aiTrendByDate[dk].totalRequests += (d.reportAnalysesCount || 0) + (d.chatbotRequestsCount || 0) + (d.reportChatRequestsCount || 0);
      aiTrendByDate[dk].tokens += d.tokens?.totalTokens || 0;
    }

    return res.status(200).json({
      success: true,
      analytics: {
        summary: {
          totalUsers: (users || []).length,
          patients: (users || []).filter((u) => u.role === 'PATIENT').length,
          doctors: (users || []).filter((u) => u.role === 'DOCTOR').length,
          approvedDoctors: (users || []).filter(isDoctorApproved).length,
          totalAppointments: (appts || []).length,
          totalTickets: (tickets || []).length
        },
        userGrowth: Object.values(userGrowthByMonth).sort((a, b) => a.month.localeCompare(b.month)),
        doctorSpecializations: Object.entries(doctorSpecs).map(([specialization, count]) => ({ specialization, count })),
        appointmentStatuses: [
          { status: 'Pending', count: (appts || []).filter((a) => a.status === 'Pending').length },
          { status: 'Confirmed', count: (appts || []).filter((a) => a.status === 'Confirmed').length },
          { status: 'Completed', count: (appts || []).filter((a) => a.status === 'Completed').length },
          { status: 'Rejected', count: (appts || []).filter((a) => a.status === 'Rejected').length },
          { status: 'Cancelled', count: (appts || []).filter((a) => a.status === 'Cancelled').length }
        ],
        appointmentsTimeline: Object.entries(appointmentsByDate)
          .map(([date, count]) => ({ date, count }))
          .sort((a, b) => a.date.localeCompare(b.date))
          .slice(-14),
        aiUsageTrend: Object.values(aiTrendByDate).sort((a, b) => a.dateKey.localeCompare(b.dateKey)).slice(-14)
      }
    });
  } catch (error) {
    console.error('[Admin Analytics Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to generate analytics' });
  }
};

// ==============================================================================
// 11. SECURITY & AUDIT LOGS
// ==============================================================================
const getSecurityLogsAdmin = async (req, res) => {
  try {
    const { category = 'ALL', search = '' } = req.query;
    const logs = await MongoDb.auditLogs.find({});
    const q = String(search || '').trim().toLowerCase();

    const filtered = (logs || [])
      .map((l) => (l.toJSON ? l.toJSON() : l))
      .filter((l) => {
        const act = String(l.action || '').toUpperCase();
        if (category === 'ADMIN_AUTH' && !act.includes('ADMIN_LOGIN')) return false;
        if (category === 'FAILED_LOGINS' && !act.includes('FAILED') && !act.includes('LOCKED') && !act.includes('RATE_LIMITED')) return false;
        if (category === 'VERIFICATION' && !act.includes('VERIFICATION')) return false;
        if (category === 'STATUS_CHANGES' && !act.includes('STATUS_UPDATED') && !act.includes('SUSPENDED')) return false;
        if (category === 'PERMISSIONS' && !act.includes('ROLE') && !act.includes('ADMIN_CREATED') && !act.includes('CONSENT')) return false;
        if (category === 'SUSPICIOUS' && !act.includes('FAILED') && !act.includes('LOCKED') && !act.includes('FORBIDDEN') && !act.includes('DENIED') && !act.includes('BLOCKED') && !act.includes('RATE_LIMITED')) return false;

        if (q) {
          const hay = [l.action, l.actorRole, l.actorId, l.targetType, l.targetId, JSON.stringify(l.details || {})].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    return res.status(200).json({ success: true, count: filtered.length, logs: filtered });
  } catch (error) {
    console.error('[Admin Security Logs Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to retrieve security logs' });
  }
};

// ==============================================================================
// 12. ROLES & PERMISSIONS (SUPER_ADMIN Provisioning Only)
// ==============================================================================
const getRolesAndAdmins = async (req, res) => {
  try {
    const adminUsers = await MongoDb.users.find({ role: 'ADMIN' });
    const sanitizedAdmins = (adminUsers || []).map((u) => {
      const aRole = u.adminRole || ADMIN_ROLES.SUPER_ADMIN;
      return {
        id: String(u._id || u.id),
        roleId: u.roleId || '',
        name: u.name,
        email: u.email,
        adminRole: aRole,
        permissions: getPermissionsForAdminRole(aRole, u.adminPermissions),
        accountStatus: u.accountStatus || 'ACTIVE',
        status: u.accountStatus === 'SUSPENDED' ? 'Suspended' : 'Active',
        createdAt: u.createdAt
      };
    });

    return res.status(200).json({
      success: true,
      roleDefinitions: ROLE_DEFINITIONS,
      admins: sanitizedAdmins
    });
  } catch (error) {
    console.error('[Admin Roles List Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load admin roles' });
  }
};

const createAdditionalAdmin = async (req, res) => {
  try {
    // Only SUPER_ADMIN can create additional admin accounts
    const callerRole = req.user.adminRole || ADMIN_ROLES.SUPER_ADMIN;
    if (callerRole !== ADMIN_ROLES.SUPER_ADMIN) {
      return res.status(403).json({
        success: false,
        error: 'Only Super Admin can create additional Admin accounts.'
      });
    }

    const { name, email, password, adminRole = ADMIN_ROLES.VERIFICATION_ADMIN } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanName = String(name || '').trim();
    const targetAdminRole = String(adminRole || '').toUpperCase();

    if (!cleanName || cleanName.length < 3 || !cleanEmail || !cleanEmail.includes('@') || !password || String(password).length < 8) {
      return res.status(400).json({
        success: false,
        error: 'Valid name (3+ chars), email, and strong password (8+ chars) are required.'
      });
    }

    if (!ADMIN_ROLES[targetAdminRole]) {
      return res.status(400).json({
        success: false,
        error: `Invalid adminRole. Allowed: ${Object.keys(ADMIN_ROLES).join(', ')}`
      });
    }

    const existing = await MongoDb.users.findOne({ email: cleanEmail });
    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email already exists.'
      });
    }

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(String(password), salt);

    const created = await MongoDb.users.create({
      roleId: generateRoleId('ADMIN'),
      name: cleanName,
      email: cleanEmail,
      password: hashedPassword,
      role: 'ADMIN',
      adminRole: targetAdminRole,
      adminPermissions: getPermissionsForAdminRole(targetAdminRole),
      emailVerified: true,
      verified: true,
      accountStatus: 'ACTIVE'
    });

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'ADMIN_ACCOUNT_CREATED',
      targetType: 'User',
      targetId: String(created._id || created.id),
      details: { createdAdminRole: targetAdminRole, targetEmail: cleanEmail },
      req
    });

    return res.status(201).json({
      success: true,
      message: `${targetAdminRole} account created successfully.`,
      admin: {
        id: String(created._id || created.id),
        name: created.name,
        email: created.email,
        adminRole: targetAdminRole,
        permissions: getPermissionsForAdminRole(targetAdminRole),
        accountStatus: 'ACTIVE'
      }
    });
  } catch (error) {
    console.error('[Create Admin Account Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to create admin account' });
  }
};

const updateAdminRoleOrStatus = async (req, res) => {
  try {
    const callerRole = req.user.adminRole || ADMIN_ROLES.SUPER_ADMIN;
    if (callerRole !== ADMIN_ROLES.SUPER_ADMIN) {
      return res.status(403).json({
        success: false,
        error: 'Only Super Admin can modify admin roles or permissions.'
      });
    }

    const { id } = req.params;
    const { adminRole, accountStatus } = req.body;
    const callerId = String(req.user._id || req.user.id);

    const targetAdmin = await MongoDb.users.findById(id);
    if (!targetAdmin || targetAdmin.role !== 'ADMIN') {
      return res.status(404).json({ success: false, error: 'Administrator account not found' });
    }

    if (String(targetAdmin._id || targetAdmin.id) === callerId) {
      if (accountStatus === 'SUSPENDED' || (adminRole && adminRole !== ADMIN_ROLES.SUPER_ADMIN)) {
        return res.status(403).json({
          success: false,
          error: 'Super Admin cannot suspend or demote their own account.'
        });
      }
    }

    if (adminRole) {
      const nextRole = String(adminRole).toUpperCase();
      if (!ADMIN_ROLES[nextRole]) {
        return res.status(400).json({ success: false, error: 'Invalid adminRole' });
      }
      targetAdmin.adminRole = nextRole;
      targetAdmin.adminPermissions = getPermissionsForAdminRole(nextRole);
    }

    if (accountStatus) {
      const nextSt = String(accountStatus).toUpperCase();
      if (!['ACTIVE', 'SUSPENDED'].includes(nextSt)) {
        return res.status(400).json({ success: false, error: 'Invalid accountStatus' });
      }
      targetAdmin.accountStatus = nextSt;
    }

    await targetAdmin.save();

    await recordAuditLog({
      actorId: callerId,
      actorRole: 'ADMIN',
      action: 'ADMIN_ROLE_OR_PERMISSION_UPDATED',
      targetType: 'User',
      targetId: String(id),
      details: { adminRole: targetAdmin.adminRole, accountStatus: targetAdmin.accountStatus },
      req
    });

    return res.status(200).json({
      success: true,
      admin: {
        id: String(targetAdmin._id || targetAdmin.id),
        name: targetAdmin.name,
        email: targetAdmin.email,
        adminRole: targetAdmin.adminRole,
        permissions: getPermissionsForAdminRole(targetAdmin.adminRole, targetAdmin.adminPermissions),
        accountStatus: targetAdmin.accountStatus
      }
    });
  } catch (error) {
    console.error('[Update Admin Role Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to update admin account' });
  }
};

// ==============================================================================
// 13. SYSTEM SETTINGS
// ==============================================================================
const getSystemSettingsAdmin = async (req, res) => {
  try {
    const settings = await MongoDb.systemSettings.get();
    return res.status(200).json({
      success: true,
      settings,
      environmentInfo: {
        nodeEnv: config.server.nodeEnv,
        otpEnabled: config.auth.otpEnabled,
        dailyLimits: getDailyLimits()
      }
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to load settings' });
  }
};

const updateSystemSettingsAdmin = async (req, res) => {
  try {
    const {
      maintenanceMode,
      maintenanceMessage,
      allowDoctorRegistration,
      allowPatientRegistration,
      requireNmcVerification,
      sessionTimeoutMinutes
    } = req.body;

    const updates = {
      updatedBy: String(req.user._id || req.user.id)
    };
    if (typeof maintenanceMode === 'boolean') updates.maintenanceMode = maintenanceMode;
    if (typeof maintenanceMessage === 'string') updates.maintenanceMessage = maintenanceMessage.trim();
    if (typeof allowDoctorRegistration === 'boolean') updates.allowDoctorRegistration = allowDoctorRegistration;
    if (typeof allowPatientRegistration === 'boolean') updates.allowPatientRegistration = allowPatientRegistration;
    if (typeof requireNmcVerification === 'boolean') updates.requireNmcVerification = requireNmcVerification;
    if (Number.isFinite(Number(sessionTimeoutMinutes))) updates.sessionTimeoutMinutes = Number(sessionTimeoutMinutes);

    const updated = await MongoDb.systemSettings.update(updates);

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'SYSTEM_SETTINGS_UPDATED',
      targetType: 'SystemSetting',
      targetId: 'global_platform_settings',
      details: updates,
      req
    });

    return res.status(200).json({ success: true, settings: updated });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to update settings' });
  }
};

// ==============================================================================
// 13. UNIFIED USER DIRECTORY, DETAIL INSPECTION & MULTI-ROLE GOVERNANCE
// ==============================================================================
const listUnifiedUsersAdmin = async (req, res) => {
  try {
    const { search = '', role = 'ALL', status = 'ALL', page = '1', limit = '50' } = req.query;
    const q = String(search || '').trim().toLowerCase();
    const roleFilter = String(role || 'ALL').trim().toUpperCase();
    const statusFilter = String(status || 'ALL').trim().toUpperCase();

    const [allUsers, allPatients, allDoctors, allHealthIds] = await Promise.all([
      MongoDb.users.find({}),
      MongoDb.patients.find({}),
      MongoDb.doctors.find({}),
      MongoDb.healthIds.find ? MongoDb.healthIds.find({}) : Promise.resolve([])
    ]);

    const patientByUid = new Map((allPatients || []).map((p) => [String(p.userId), p]));
    const doctorByUid = new Map((allDoctors || []).map((d) => [String(d.userId), d]));
    const healthIdByUid = new Map((allHealthIds || []).map((h) => [String(h.userId), h]));

    let users = (allUsers || []).map((u) => {
      const uid = String(u._id || u.id);
      const pat = patientByUid.get(uid);
      const doc = doctorByUid.get(uid);
      const hid = healthIdByUid.get(uid);
      const rolesList = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles.map((r) => String(r).toUpperCase()) : [String(u.role || 'PATIENT').toUpperCase()];
      return {
        id: uid,
        userId: u.userId || uid,
        roleId: u.roleId || '',
        fullName: u.fullName || u.name || 'User',
        name: u.name || u.fullName || 'User',
        email: u.normalizedEmail || u.email || '',
        phone: u.phone || pat?.phone || doc?.phone || '',
        role: u.role || 'PATIENT',
        roles: [...new Set(rolesList)],
        roleStatuses: u.roleStatuses || { [u.role || 'PATIENT']: u.role === 'DOCTOR' ? (doc?.verificationStatus || 'PENDING') : 'ACTIVE' },
        adminRole: u.role === 'ADMIN' ? (u.adminRole || 'SUPER_ADMIN') : undefined,
        emailVerified: Boolean(u.emailVerified || u.verified),
        accountStatus: u.accountStatus || 'ACTIVE',
        isActive: u.isActive !== false && u.accountStatus !== 'SUSPENDED',
        linkedProfiles: {
          patientProfileId: pat ? String(pat._id || pat.id) : null,
          patientId: pat?.patientId || null,
          healthId: u.healthId || pat?.healthId || hid?.healthId || null,
          doctorProfileId: doc ? String(doc._id || doc.id) : null,
          doctorId: doc?.doctorId || null,
          doctorVerificationStatus: doc?.verificationStatus || u.doctorVerification?.status || null
        },
        createdAt: u.createdAt || null
      };
    });

    users = users.filter((u) => {
      if (roleFilter !== 'ALL') {
        if (!u.roles.includes(roleFilter) && !(roleFilter === 'ADMIN' && u.roles.includes('SUPER_ADMIN'))) {
          return false;
        }
      }
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'ACTIVE' && (u.accountStatus === 'SUSPENDED' || !u.isActive)) return false;
        if (statusFilter === 'SUSPENDED' && u.accountStatus !== 'SUSPENDED' && u.isActive) return false;
        if (statusFilter === 'PENDING' && u.accountStatus !== 'PENDING_VERIFICATION' && u.linkedProfiles.doctorVerificationStatus !== 'PENDING') return false;
      }
      if (q) {
        const hay = [u.userId, u.id, u.fullName, u.email, u.phone, u.roleId, u.linkedProfiles.healthId, ...u.roles].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    users.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const total = users.length;
    const paged = users.slice((pageNum - 1) * limitNum, pageNum * limitNum);

    return res.status(200).json({
      success: true,
      count: total,
      page: pageNum,
      limit: limitNum,
      users: paged
    });
  } catch (error) {
    console.error('[Admin List Unified Users Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load unified user directory' });
  }
};

const getUnifiedUserDetailAdmin = async (req, res) => {
  try {
    const { id } = req.params;
    let user = await MongoDb.users.findById(id);
    if (!user) {
      user = await MongoDb.users.findOne({ userId: id });
    }
    if (!user) {
      return res.status(404).json({ success: false, error: 'User not found' });
    }

    const uid = String(user._id || user.id);
    const [patProf, docProf, hidRec, allAppts, allLogs] = await Promise.all([
      MongoDb.patients.findOne({ userId: uid }),
      MongoDb.doctors.findOne({ userId: uid }),
      MongoDb.healthIds.findOne ? MongoDb.healthIds.findOne({ userId: uid }) : Promise.resolve(null),
      MongoDb.appointments.find({}),
      MongoDb.auditLogs.find({})
    ]);

    const relatedAppointments = (allAppts || [])
      .filter((a) => String(a.patientId) === uid || String(a.patientUserId) === uid || String(a.doctorId) === uid || String(a.doctorUserId) === uid)
      .slice(0, 25)
      .map((a) => ({
        id: String(a._id || a.id),
        date: a.date,
        time: a.time,
        status: a.status,
        consultationType: a.consultationType,
        patientName: a.patientName,
        doctorName: a.doctorName
      }));

    const auditHistory = (allLogs || [])
      .filter((l) => String(l.actorId) === uid || String(l.targetId) === uid)
      .slice(0, 30);

    const safeRoles = Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];

    return res.status(200).json({
      success: true,
      user: {
        id: uid,
        userId: user.userId || uid,
        roleId: user.roleId || '',
        fullName: user.fullName || user.name,
        email: user.normalizedEmail || user.email,
        phone: user.phone || '',
        role: user.role,
        roles: safeRoles,
        roleStatuses: user.roleStatuses || { [user.role]: user.role === 'DOCTOR' ? (docProf?.verificationStatus || 'PENDING') : 'ACTIVE' },
        adminRole: user.role === 'ADMIN' ? (user.adminRole || 'SUPER_ADMIN') : undefined,
        emailVerified: Boolean(user.emailVerified || user.verified),
        accountStatus: user.accountStatus || 'ACTIVE',
        isActive: user.isActive !== false && user.accountStatus !== 'SUSPENDED',
        healthId: user.healthId || hidRec?.healthId || patProf?.healthId || null,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt
      },
      linkedProfiles: {
        patientProfile: patProf
          ? {
              id: String(patProf._id || patProf.id),
              patientId: patProf.patientId,
              healthId: patProf.healthId,
              dateOfBirth: patProf.dateOfBirth,
              gender: patProf.gender,
              bloodGroup: patProf.bloodGroup,
              createdAt: patProf.createdAt
            }
          : null,
        doctorProfile: docProf
          ? {
              id: String(docProf._id || docProf.id),
              doctorId: docProf.doctorId,
              specialization: docProf.specialization,
              qualification: docProf.qualification,
              medicalRegistrationNumber: docProf.medicalRegistrationNumber,
              registrationAuthority: docProf.registrationAuthority,
              experience: docProf.experience,
              consultationFee: docProf.consultationFee,
              clinicName: docProf.clinicName,
              clinicAddress: docProf.clinicAddress,
              city: docProf.city,
              verificationStatus: docProf.verificationStatus,
              approvedAt: docProf.approvedAt,
              approvedByName: docProf.approvedByName,
              rejectionReason: docProf.rejectionReason
            }
          : null
      },
      relatedAppointments,
      auditHistory
    });
  } catch (error) {
    console.error('[Admin User Detail Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to load user details' });
  }
};

const manageUserRoleAdmin = async (req, res) => {
  try {
    const callerRole = req.user.adminRole || ADMIN_ROLES.SUPER_ADMIN;
    if (callerRole !== ADMIN_ROLES.SUPER_ADMIN) {
      return res.status(403).json({
        success: false,
        error: 'Only Super Admin can manage multi-role assignments or revoke user roles.'
      });
    }

    const { id } = req.params;
    const action = String(req.body?.action || '').trim().toUpperCase();
    const targetRole = String(req.body?.targetRole || '').trim().toUpperCase();
    const reason = String(req.body?.reason || '').trim();

    let user = await MongoDb.users.findById(id);
    if (!user) user = await MongoDb.users.findOne({ userId: id });
    if (!user) {
      return res.status(404).json({ success: false, error: 'User account not found' });
    }

    const uid = String(user._id || user.id);
    if (uid === String(req.user._id || req.user.id) && (action === 'SUSPEND_USER' || action === 'REVOKE_ROLE')) {
      return res.status(400).json({ success: false, error: 'You cannot suspend or revoke your own active Super Admin account.' });
    }

    if (action === 'SUSPEND_USER') {
      user.accountStatus = 'SUSPENDED';
      user.isActive = false;
      await user.save();
      if (MongoDb.sessions) {
        await MongoDb.sessions.updateMany({ userId: uid, isRevoked: false }, { $set: { isRevoked: true, revokedAt: new Date() } }).catch(() => {});
      }
    } else if (action === 'REACTIVATE_USER') {
      user.accountStatus = user.role === 'DOCTOR' && user.doctorVerification?.status === 'APPROVED' ? 'VERIFIED' : 'ACTIVE';
      user.isActive = true;
      await user.save();
    } else if (['APPROVE_ROLE', 'REVOKE_ROLE', 'ACTIVATE_ROLE'].includes(action)) {
      if (!['PATIENT', 'DOCTOR'].includes(targetRole)) {
        return res.status(400).json({ success: false, error: 'Target role must be PATIENT or DOCTOR.' });
      }
      const rolesList = Array.isArray(user.roles) && user.roles.length > 0 ? [...user.roles] : [String(user.role || 'PATIENT').toUpperCase()];
      const nextStatuses = { ...(user.roleStatuses && typeof user.roleStatuses === 'object' ? user.roleStatuses : {}) };

      if (action === 'REVOKE_ROLE') {
        user.roles = rolesList.filter((r) => r !== targetRole);
        if (user.roles.length === 0) user.roles = ['PATIENT'];
        nextStatuses[targetRole] = 'REVOKED';
        if (targetRole === 'DOCTOR') {
          user.doctorVerification = { ...(user.doctorVerification || {}), status: 'REJECTED', rejectionReason: reason || 'Role revoked by Super Admin' };
          await MongoDb.doctors.findOneAndUpdate({ userId: uid }, { $set: { verificationStatus: 'REJECTED', rejectionReason: reason || 'Role revoked by Super Admin' } }).catch(() => {});
        }
        if (user.role === targetRole && user.roles.length > 0) {
          user.role = user.roles[0];
        }
      } else {
        if (!rolesList.includes(targetRole)) rolesList.push(targetRole);
        user.roles = [...new Set(rolesList)];
        nextStatuses[targetRole] = targetRole === 'DOCTOR' ? 'APPROVED' : 'ACTIVE';
        if (targetRole === 'DOCTOR') {
          const verifiedAt = new Date();
          user.doctorVerification = {
            ...(user.doctorVerification || {}),
            status: 'APPROVED',
            verifiedAt,
            verifiedBy: String(req.user._id || req.user.id),
            verifiedByName: req.user.name || 'Super Admin',
            rejectionReason: ''
          };
          await MongoDb.doctors.findOneAndUpdate(
            { userId: uid },
            {
              $set: {
                verificationStatus: 'APPROVED',
                approvedAt: verifiedAt,
                approvedBy: String(req.user._id || req.user.id),
                approvedByName: req.user.name || 'Super Admin',
                rejectionReason: ''
              },
              $setOnInsert: {
                userId: uid,
                doctorId: user.roleId || `DOC-${uid.slice(-6).toUpperCase()}`,
                fullName: user.fullName || user.name || 'Doctor',
                email: user.normalizedEmail || user.email || '',
                phone: user.phone || ''
              }
            },
            { upsert: true }
          ).catch(() => {});
        }
      }
      user.roleStatuses = nextStatuses;
      if (typeof user.markModified === 'function') {
        user.markModified('roles');
        user.markModified('roleStatuses');
        user.markModified('doctorVerification');
      }
      await user.save();
    } else {
      return res.status(400).json({ success: false, error: 'Unsupported role management action.' });
    }

    await recordAuditLog({
      actorId: String(req.user._id || req.user.id),
      actorRole: 'ADMIN',
      action: 'ADMIN_USER_ROLE_UPDATED',
      targetType: 'User',
      targetId: uid,
      details: { action, targetRole: targetRole || null, reason },
      req
    });

    return res.status(200).json({
      success: true,
      message: `Updated user account (${action})`,
      user: user.toAuthJSON ? user.toAuthJSON() : user
    });
  } catch (error) {
    console.error('[Admin Manage User Role Error]:', error.message);
    return res.status(500).json({ success: false, error: 'Failed to update user roles or status' });
  }
};

/**
 * Permanently deletes a Patient or Doctor user account, credentials, OTPs,
 * active sessions, and linked identity profiles while protecting Admin/Super Admin
 * accounts and preserving existing medical reports and appointment history.
 */
const deleteUserAdmin = async (req, res) => {
  try {
    const rawId = String(req.params?.id || '').trim();
    if (!rawId || rawId.length > 128 || !/^[A-Za-z0-9_-]{3,128}$/.test(rawId)) {
      return res.status(400).json({
        success: false,
        code: 'INVALID_USER_ID',
        error: 'Valid user ID is required.'
      });
    }

    let targetUser = await MongoDb.users.findById(rawId);
    if (!targetUser) {
      targetUser = await MongoDb.users.findOne({ userId: rawId });
    }
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        code: 'USER_NOT_FOUND',
        error: 'User account not found.'
      });
    }

    const uid = String(targetUser._id || targetUser.id);
    const actorId = String(req.user?._id || req.user?.id || '');
    if (actorId && uid === actorId) {
      return res.status(403).json({
        success: false,
        code: 'CANNOT_DELETE_SELF',
        error: 'You cannot delete your own active administrator account.'
      });
    }

    const effectiveRoles =
      Array.isArray(targetUser.roles) && targetUser.roles.length > 0
        ? [...new Set(targetUser.roles.map((r) => String(r || '').toUpperCase()))]
        : [String(targetUser.role || '').toUpperCase()];

    const isProtectedAdmin =
      effectiveRoles.includes('SUPER_ADMIN') ||
      effectiveRoles.includes('ADMIN') ||
      ['SUPER_ADMIN', 'ADMIN'].includes(String(targetUser.adminRole || '').toUpperCase());

    if (isProtectedAdmin) {
      return res.status(403).json({
        success: false,
        code: 'PROTECTED_ADMIN_ACCOUNT',
        error: 'Super Admin and Administrator accounts cannot be deleted through this feature.'
      });
    }

    const cleanEmail = String(targetUser.normalizedEmail || targetUser.email || '').trim().toLowerCase();

    // Locate only profiles owned by this specific userId (never touch unrelated users or medical/appointment records)
    const [matchedPatients, matchedDoctors, matchedHealthIds] = await Promise.all([
      MongoDb.patients.find({ userId: uid }),
      MongoDb.doctors.find({ userId: uid }),
      MongoDb.healthIds.find ? MongoDb.healthIds.find({ userId: uid }) : Promise.resolve([])
    ]);

    const sessionsResult = await MongoDb.sessions.deleteMany({ userId: uid });
    const otpFilter = cleanEmail ? { $or: [{ userId: uid }, { email: cleanEmail }] } : { userId: uid };
    const otpsResult = await MongoDb.otps.deleteMany(otpFilter);

    let patientProfilesRemoved = 0;
    for (const pat of matchedPatients || []) {
      const removed = await MongoDb.patients.deleteById(String(pat._id || pat.id));
      if (removed) patientProfilesRemoved += 1;
    }

    let doctorProfilesRemoved = 0;
    for (const doc of matchedDoctors || []) {
      const removed = await MongoDb.doctors.deleteById(String(doc._id || doc.id));
      if (removed) doctorProfilesRemoved += 1;
    }

    let healthIdsRemoved = 0;
    for (const hid of matchedHealthIds || []) {
      const removed = await MongoDb.healthIds.deleteById(String(hid._id || hid.id));
      if (removed) healthIdsRemoved += 1;
    }

    const userDeleted = await MongoDb.users.deleteById(uid);
    if (!userDeleted) {
      return res.status(500).json({
        success: false,
        code: 'DELETE_FAILED',
        error: 'Failed to permanently delete user record from database.'
      });
    }

    // Record privacy-conscious audit log without storing unnecessary personal data
    await recordAuditLog({
      actorId,
      actorRole: 'ADMIN',
      action: 'ADMIN_USER_PERMANENTLY_DELETED',
      targetType: 'User',
      targetId: uid,
      details: {
        deletedRoles: effectiveRoles,
        patientProfilesRemoved,
        doctorProfilesRemoved,
        healthIdsRemoved,
        sessionsRemoved: Number(sessionsResult?.deletedCount || 0),
        otpsRemoved: Number(otpsResult?.deletedCount || 0),
        medicalReportsPreserved: true,
        appointmentsPreserved: true
      },
      req
    });

    return res.status(200).json({
      success: true,
      message: 'User deleted successfully.',
      deletedUserId: uid,
      deletedRoles: effectiveRoles,
      cleanup: {
        userDeleted: true,
        sessionsRemoved: Number(sessionsResult?.deletedCount || 0),
        otpsRemoved: Number(otpsResult?.deletedCount || 0),
        patientProfilesRemoved,
        doctorProfilesRemoved,
        healthIdsRemoved
      }
    });
  } catch (error) {
    console.error('[Admin Delete User Error]:', error?.message || error);
    return res.status(500).json({
      success: false,
      error: error?.statusCode === 503 ? error.message : 'Failed to permanently delete user.'
    });
  }
};

module.exports = {
  adminSetupSuperAdmin,
  adminLogin,
  adminGetMe,
  adminLogout,
  getAdminOverview,
  getAdminDatabaseHealth,
  listPatients,
  getPatientDetail,
  updatePatientStatus,
  listDoctorsAdminDetailed,
  listPendingDoctorsAdmin,
  approveDoctorAdmin,
  rejectDoctorAdmin,
  getDoctorDetailAdmin,
  adminVerifyDoctor,
  updateDoctorStatusAdmin,
  listAppointmentsAdmin,
  getAppointmentDetailAdmin,
  getHealthRecordsOversight,
  listMedicalReportsMetadataAdmin,
  getAiMonitoring,
  listSupportTicketsAdmin,
  respondSupportTicketAdmin,
  createUserSupportTicket,
  getMySupportTickets,
  listPlatformNotificationsAdmin,
  createPlatformNotificationAdmin,
  markNotificationReadAdmin,
  deleteNotificationAdmin,
  getAdminAnalytics,
  getSecurityLogsAdmin,
  getRolesAndAdmins,
  createAdditionalAdmin,
  updateAdminRoleOrStatus,
  listUnifiedUsersAdmin,
  getUnifiedUserDetailAdmin,
  manageUserRoleAdmin,
  deleteUserAdmin,
  getSystemSettingsAdmin,
  updateSystemSettingsAdmin
};
