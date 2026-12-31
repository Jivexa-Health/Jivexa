const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

const normalizeEmailValue = (email) => String(email || '').trim().toLowerCase();
const generateCanonicalUserId = () => `JIV-USER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

const User = require('../models/User');
const Patient = require('../models/Patient');
const Doctor = require('../models/Doctor');
const HealthId = require('../models/HealthId');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const PharmacyOrder = require('../models/PharmacyOrder');
const AmbulanceRequest = require('../models/AmbulanceRequest');
const Conversation = require('../models/Conversation');
const MedicalReport = require('../models/MedicalReport');
const Session = require('../models/Session');
const AuditLog = require('../models/AuditLog');
const SupportTicket = require('../models/SupportTicket');
const PlatformNotification = require('../models/PlatformNotification');
const SystemSetting = require('../models/SystemSetting');
const AiDailyUsage = require('../models/AiDailyUsage');
const EmailOtp = require('../models/EmailOtp');
const {
  connectDB,
  disconnectDB,
  isMongoConfigured,
  isDatabaseConnected,
  checkDatabaseHealth
} = require('../config/db');

// File-backed local storage file for offline development resilience
const LOCAL_STORE_FILE = path.resolve(__dirname, '../../.local_db.json');

const localStore = {
  users: [],
  patients: [],
  doctors: [],
  healthIds: [],
  sessions: [],
  appointments: [],
  prescriptions: [],
  pharmacyOrders: [],
  ambulanceRequests: [],
  conversations: [],
  medicalReports: [],
  auditLogs: [],
  supportTickets: [],
  platformNotifications: [],
  systemSettings: [],
  otps: []
};

const isStrictProductionPersistence = () => process.env.NODE_ENV === 'production';

const createProductionDatabaseError = (operation = 'database query', cause = null) => {
  const err = new Error(`MongoDB Atlas unavailable in production (${operation})${cause?.message ? `: ${cause.message}` : ''}`);
  err.code = 'DATABASE_UNAVAILABLE';
  err.statusCode = 503;
  return err;
};

// Safe bootstrap from file ONLY in non-production environments (never in production)
try {
  if (!isStrictProductionPersistence() && fs.existsSync(LOCAL_STORE_FILE)) {
    const raw = fs.readFileSync(LOCAL_STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    for (const key of Object.keys(localStore)) {
      if (Array.isArray(parsed[key])) {
        localStore[key] = parsed[key];
      }
    }
  }
} catch (e) {
  // Silent fallback in dev/test only
}

let saveTimer = null;
const persistLocalStore = () => {
  if (isStrictProductionPersistence()) return;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(localStore, null, 2), 'utf8');
    } catch (e) {}
  }, 250);
};

// Helper: simple dot-path getter for localStore filtering
const getByPath = (obj, keyPath) => {
  if (!obj || !keyPath) return undefined;
  return keyPath.split('.').reduce((acc, part) => (acc !== undefined && acc !== null ? acc[part] : undefined), obj);
};

const matchesFilter = (doc, filter = {}) => {
  if (!filter || Object.keys(filter).length === 0) return true;
  for (const [key, val] of Object.entries(filter)) {
    if (key === '$or' && Array.isArray(val)) {
      if (!val.some((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    if (key === '$and' && Array.isArray(val)) {
      if (!val.every((sub) => matchesFilter(doc, sub))) return false;
      continue;
    }
    const docVal = getByPath(doc, key);
    if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof RegExp)) {
      if (Array.isArray(val.$in)) {
        const candidates = Array.isArray(docVal) ? docVal.map(String) : [String(docVal)];
        if (!val.$in.map(String).some((v) => candidates.includes(v))) return false;
      }
      if (val.$ne !== undefined) {
        if (String(docVal) === String(val.$ne)) return false;
      }
      if (val.$gt !== undefined || val.$gte !== undefined || val.$lt !== undefined || val.$lte !== undefined) {
        const toComparable = (v) => (v instanceof Date ? v.getTime() : typeof v === 'string' && !Number.isNaN(Date.parse(v)) && Number.isNaN(Number(v)) ? Date.parse(v) : Number(v));
        const lhs = toComparable(docVal);
        if (Number.isNaN(lhs)) return false;
        if (val.$gt !== undefined && !(lhs > toComparable(val.$gt))) return false;
        if (val.$gte !== undefined && !(lhs >= toComparable(val.$gte))) return false;
        if (val.$lt !== undefined && !(lhs < toComparable(val.$lt))) return false;
        if (val.$lte !== undefined && !(lhs <= toComparable(val.$lte))) return false;
      }
      continue;
    }
    if (Array.isArray(docVal)) {
      if (!docVal.map(String).includes(String(val))) return false;
    } else if (String(docVal) !== String(val)) {
      return false;
    }
  }
  return true;
};

const isConnectivityError = (err) => {
  if (!err) return true;
  if (!isDatabaseConnected()) return true;
  const name = String(err.name || '');
  const msg = String(err.message || '').toLowerCase();
  return (
    name === 'MongoNetworkError' ||
    name === 'MongoServerSelectionError' ||
    name === 'MongoNotConnectedError' ||
    msg.includes('topology is closed') ||
    msg.includes('client must be connected') ||
    msg.includes('econnrefused') ||
    msg.includes('etimedout') ||
    msg.includes('socket timed out')
  );
};

const deleteModelDocById = async (Model, id) => {
  const idStr = String(id || '').trim();
  if (!idStr) return false;
  const res = await Model.deleteOne({ _id: idStr });
  if (res.deletedCount > 0) return true;
  if (mongoose.Types.ObjectId.isValid(idStr)) {
    const nativeRes = await Model.collection.deleteOne({ _id: new mongoose.Types.ObjectId(idStr) });
    if (nativeRes.deletedCount > 0) return true;
  }
  return false;
};

// Compatibility helper for existing Atlas documents created with native ObjectId _id
const wrapNativeMongoDoc = (Model, raw, extraMethodsFactory = null) => {
  if (!raw) return null;
  const nativeObjectId = raw._id;
  const doc = { ...raw, _id: String(raw._id), id: String(raw._id) };
  if (extraMethodsFactory) extraMethodsFactory(doc);
  doc.markModified = function () {};
  doc.toJSON = function () {
    const out = { ...this };
    for (const k of Object.keys(out)) {
      if (typeof out[k] === 'function') delete out[k];
    }
    return out;
  };
  doc.save = async function () {
    this.updatedAt = new Date();
    const copy = {};
    for (const [k, v] of Object.entries(this)) {
      if (k === '_id' || k === 'id' || typeof v === 'function') continue;
      copy[k] = v;
    }
    await Model.collection.updateOne({ _id: nativeObjectId }, { $set: copy });
    return this;
  };
  return doc;
};

const findByIdNativeFallback = async (Model, id, extraMethodsFactory = null) => {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) return null;
  try {
    const raw = await Model.collection.findOne({ _id: new mongoose.Types.ObjectId(String(id)) });
    return raw ? wrapNativeMongoDoc(Model, raw, extraMethodsFactory) : null;
  } catch (_) {
    return null;
  }
};

const attachUserMethods = (user) => {
  user.toAuthJSON = function () {
    const primaryRole = String(this.role || 'PATIENT').toUpperCase();
    const effectiveRoles = Array.isArray(this.roles) && this.roles.length > 0
      ? [...new Set(this.roles.map((r) => String(r).toUpperCase()))]
      : [primaryRole];
    const isDoctor = primaryRole === 'DOCTOR' || effectiveRoles.includes('DOCTOR');
    const isAdmin = primaryRole === 'ADMIN' || effectiveRoles.includes('ADMIN') || effectiveRoles.includes('SUPER_ADMIN');
    return {
      id: this._id,
      _id: this._id,
      userId: this.userId || this._id,
      roleId: this.roleId || '',
      name: this.name || this.fullName,
      fullName: this.fullName || this.name,
      email: this.email,
      normalizedEmail: this.normalizedEmail || normalizeEmailValue(this.email),
      role: this.role || 'PATIENT',
      roles: effectiveRoles,
      roleStatuses: this.roleStatuses || { [primaryRole]: isDoctor ? (this.doctorVerification?.status || 'PENDING') : 'ACTIVE' },
      healthId: this.healthId || '',
      phone: this.phone || '',
      age: this.age !== undefined ? this.age : null,
      dob: this.dob || '',
      gender: this.gender || '',
      address: this.address || '',
      emailVerified: Boolean(this.emailVerified),
      verified: Boolean(this.verified),
      twoFactorEnabled: Boolean(this.twoFactorEnabled),
      accountStatus: this.accountStatus || 'ACTIVE',
      isActive: this.isActive !== false && this.accountStatus !== 'SUSPENDED',
      onboarded: this.onboarded !== undefined ? Boolean(this.onboarded) : true,
      ...(this.onboardingStep ? { onboardingStep: this.onboardingStep } : {}),
      ...(isAdmin ? {
        adminRole: this.adminRole || 'SUPER_ADMIN',
        adminPermissions: Array.isArray(this.adminPermissions) ? this.adminPermissions : undefined
      } : {}),
      doctorVerification: isDoctor ? (this.doctorVerification || null) : null,
      notificationPreferences: this.notificationPreferences || { inApp: true, email: true, appointmentReminders: true },
      privacySettings: this.privacySettings || { shareHealthSummaryOnBooking: false, allowEmergencyLookup: true, consentLogsEnabled: true },
      professionalDetails: this.professionalDetails || null,
      vehicleDetails: this.vehicleDetails || null,
      licenseDetails: this.licenseDetails || null,
      avatarUrl: this.avatarUrl || this.professionalDetails?.avatarUrl || this.usage?.avatarUrl || '',
      usage: this.usage || { tokenUsed: 0, tokenLimit: 10000, totalTokenUsed: 0 },
      createdAt: this.createdAt,
      updatedAt: this.updatedAt
    };
  };

  user.matchPassword = async function (enteredPassword) {
    if (!this.password || !enteredPassword) return false;
    return await bcrypt.compare(enteredPassword, this.password);
  };

  user.isLocked = function () {
    return Boolean(this.lockUntil && new Date(this.lockUntil) > new Date());
  };
};

// Helper: Wrap plain user object to match Mongoose document interface
const wrapUserDoc = (raw) => {
  if (!raw) return null;
  const user = { ...raw };
  user._id = String(raw._id || raw.id || new mongoose.Types.ObjectId());
  user.id = user._id;
  attachUserMethods(user);

  user.save = async function () {
    if (this.email) {
      this.email = normalizeEmailValue(this.email);
      this.normalizedEmail = this.email;
      const conflict = localStore.users.find(
        (u) => String(u._id || u.id) !== String(this._id) && normalizeEmailValue(u.email || u.normalizedEmail) === this.normalizedEmail
      );
      if (conflict) {
        const dupError = new Error('This email is already registered with Jivexa Health. Please log in using your existing account.');
        dupError.code = 11000;
        throw dupError;
      }
    }
    if (!this.userId) {
      this.userId = generateCanonicalUserId();
    }
    const primaryRole = String(this.role || 'PATIENT').toUpperCase();
    const baseRoles = Array.isArray(this.roles) && this.roles.length > 0 ? [...this.roles] : [primaryRole];
    if (!baseRoles.includes(primaryRole)) baseRoles.push(primaryRole);
    this.roles = [...new Set(baseRoles.map((r) => String(r).toUpperCase()))];
    if (!this.roleStatuses || typeof this.roleStatuses !== 'object') {
      this.roleStatuses = { [primaryRole]: primaryRole === 'DOCTOR' ? (this.doctorVerification?.status || 'PENDING') : 'ACTIVE' };
    }
    this.updatedAt = new Date();
    const copy = { ...this };
    delete copy.save;
    delete copy.toAuthJSON;
    delete copy.matchPassword;
    delete copy.isLocked;
    const idx = localStore.users.findIndex((u) => String(u._id || u.id) === String(this._id));
    if (idx !== -1) {
      localStore.users[idx] = copy;
    } else {
      localStore.users.push(copy);
    }
    persistLocalStore();
    return this;
  };

  return user;
};

// Helper: Wrap Appointment plain object to match Mongoose document interface
const wrapAppointmentDoc = (raw) => {
  if (!raw) return null;
  const doc = { ...raw };
  doc._id = String(raw._id || raw.id || new mongoose.Types.ObjectId());
  doc.id = doc._id;

  doc.toJSON = function () {
    const out = { ...this };
    delete out.toJSON;
    delete out.save;
    return out;
  };

  doc.save = async function () {
    this.updatedAt = new Date();
    const copy = { ...this };
    delete copy.toJSON;
    delete copy.save;
    const idx = localStore.appointments.findIndex((a) => String(a._id || a.id) === String(this._id));
    if (idx !== -1) {
      localStore.appointments[idx] = copy;
    } else {
      localStore.appointments.push(copy);
    }
    persistLocalStore();
    return this;
  };

  return doc;
};

// Helper: Wrap HealthId plain object
const wrapHealthIdDoc = (raw) => {
  if (!raw) return null;
  const doc = { ...raw };
  doc._id = String(raw._id || raw.id || new mongoose.Types.ObjectId());
  doc.id = doc._id;
  doc.save = async function () {
    const copy = { ...this };
    delete copy.save;
    const idx = localStore.healthIds.findIndex((h) => String(h._id || h.id) === String(this._id));
    if (idx !== -1) {
      localStore.healthIds[idx] = copy;
    } else {
      localStore.healthIds.push(copy);
    }
    persistLocalStore();
    return this;
  };
  return doc;
};

// Helper: Wrap Session plain object
const wrapSessionDoc = (raw) => {
  if (!raw) return null;
  const doc = { ...raw };
  doc._id = String(raw._id || raw.id || new mongoose.Types.ObjectId());
  doc.id = doc._id;
  doc.save = async function () {
    const copy = { ...this };
    delete copy.save;
    const idx = localStore.sessions.findIndex((s) => String(s.sessionId) === String(this.sessionId));
    if (idx !== -1) {
      localStore.sessions[idx] = copy;
    } else {
      localStore.sessions.push(copy);
    }
    persistLocalStore();
    return this;
  };
  return doc;
};

/**
 * MongoDB Data Access Repository Service
 * Provides idiomatic, unified database access with automated local resilience
 */
const MongoDb = {
  isAvailable() {
    if (isStrictProductionPersistence()) {
      return isDatabaseConnected();
    }
    return true;
  },

  // --- USERS ---
  users: {
    async findOne(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          const query = {};
          if (filter.email || filter.normalizedEmail) {
            const clean = normalizeEmailValue(filter.email || filter.normalizedEmail);
            query.$or = [{ normalizedEmail: clean }, { email: clean }];
          }
          if (filter.userId) {
            query.userId = String(filter.userId).trim();
          }
          if (filter.id || filter._id) {
            query._id = String(filter.id || filter._id);
          }
          if (filter.roleId) {
            query.roleId = String(filter.roleId).trim();
          }
          if (filter.role) {
            query.$or = [...(query.$or || []), { role: filter.role }, { roles: filter.role }];
          }
          if (filter.healthId) {
            if (typeof filter.healthId === 'string') {
              const cleanHid = filter.healthId.toUpperCase().trim();
              query.$or = [
                { healthId: cleanHid },
                { healthId: cleanHid.replace(/[^A-Z0-9]/g, '') }
              ];
            } else {
              query.healthId = filter.healthId;
            }
          }
          if (filter.$or && Array.isArray(filter.$or)) {
            query.$or = filter.$or.map((cond) => {
              if (cond && typeof cond.healthId === 'string') {
                return { ...cond, healthId: cond.healthId.toUpperCase().trim() };
              }
              return cond;
            });
          }
          const user = await User.findOne(query);
          if (user) return user;
          if (query._id) {
            const legacyUser = await findByIdNativeFallback(User, query._id, attachUserMethods);
            if (legacyUser) return legacyUser;
          }
        } catch (err) {
          if (!isConnectivityError(err)) {
            console.error('[MongoDB Users findOne Error]:', err.message);
          }
          // Fall through to resilient store only on connectivity failures
        }
      }

      const cleanEmail = filter.email || filter.normalizedEmail
        ? normalizeEmailValue(filter.email || filter.normalizedEmail)
        : null;
      const targetUserId = filter.userId ? String(filter.userId).trim() : null;
      const targetId = filter.id || filter._id ? String(filter.id || filter._id) : null;
      const targetRoleId = filter.roleId ? String(filter.roleId).trim() : null;
      const cleanHealthId = typeof filter.healthId === 'string' ? filter.healthId.toUpperCase().trim() : null;

      const found = localStore.users.find((u) => {
        const uRoles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
        if (filter.role && u.role !== filter.role && !uRoles.includes(filter.role)) return false;
        if (cleanEmail) {
          return normalizeEmailValue(u.normalizedEmail || u.email) === cleanEmail;
        }
        if (targetUserId) return Boolean(u.userId && String(u.userId).trim() === targetUserId);
        if (targetId) return String(u._id || u.id) === targetId;
        if (targetRoleId) return Boolean(u.roleId && String(u.roleId).trim() === targetRoleId);
        if (cleanHealthId && u.healthId) {
          const uHid = String(u.healthId).toUpperCase().trim();
          return uHid === cleanHealthId || uHid.replace(/[^A-Z0-9]/g, '') === cleanHealthId.replace(/[^A-Z0-9]/g, '');
        }
        return false;
      });

      return wrapUserDoc(found);
    },

    async findById(id) {
      if (!id) return null;
      return await this.findOne({ _id: String(id) });
    },

    async create(userData, opts = {}) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...userData };
          if (payload.id && !payload._id) {
            payload._id = String(payload.id);
          }
          if (opts.session) {
            const [created] = await User.create([payload], { session: opts.session });
            return created;
          }
          const created = await User.create(payload);
          return created;
        } catch (err) {
          if (err.code === 11000 || err.name === 'ValidationError' || err.name === 'CastError' || !isConnectivityError(err)) {
            console.error('[MongoDB Users Create Error]:', err.message);
            throw err;
          }
          // Fall through to resilient store only if database connection is unavailable
        }
      }

      const payload = { ...userData };
      payload._id = String(payload._id || payload.id || new mongoose.Types.ObjectId());
      payload.id = payload._id;
      payload.userId = payload.userId || generateCanonicalUserId();
      payload.email = normalizeEmailValue(payload.email);
      payload.normalizedEmail = payload.email;
      const primaryRole = String(payload.role || 'PATIENT').toUpperCase();
      const baseRoles = Array.isArray(payload.roles) && payload.roles.length > 0 ? [...payload.roles] : [primaryRole];
      if (!baseRoles.includes(primaryRole)) baseRoles.push(primaryRole);
      payload.roles = [...new Set(baseRoles.map((r) => String(r).toUpperCase()))];
      payload.roleStatuses = payload.roleStatuses || {
        [primaryRole]: primaryRole === 'DOCTOR' ? (payload.doctorVerification?.status || 'PENDING') : 'ACTIVE'
      };
      payload.fullName = payload.fullName || payload.name;
      payload.isActive = payload.isActive !== false && payload.accountStatus !== 'SUSPENDED';
      payload.createdAt = new Date();
      payload.updatedAt = new Date();

      // Check for duplicate email
      const existing = localStore.users.find(
        (u) => normalizeEmailValue(u.normalizedEmail || u.email) === payload.normalizedEmail
      );
      if (existing) {
        const dupError = new Error('This email is already registered with Jivexa Health. Please log in using your existing account.');
        dupError.code = 11000;
        throw dupError;
      }

      const wrapped = wrapUserDoc(payload);
      localStore.users.push(payload);
      persistLocalStore();
      return wrapped;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await User.find(filter);
        } catch (err) {}
      }
      return localStore.users.filter((u) => matchesFilter(u, filter)).map(wrapUserDoc);
    },

    async deleteById(id) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          return await deleteModelDocById(User, id);
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }
      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('users.deleteById');
      }
      const before = localStore.users.length;
      localStore.users = localStore.users.filter((u) => String(u._id || u.id) !== String(id));
      persistLocalStore();
      return localStore.users.length < before;
    }
  },

  // --- PATIENTS (Role Profile Collection linked by userId) ---
  patients: (() => {
    const wrapProfile = (raw, storeKey) => {
      if (!raw) return null;
      const doc = { ...raw };
      doc._id = String(raw._id || raw.id || new mongoose.Types.ObjectId());
      doc.id = doc._id;
      doc.markModified = function () {};
      doc.toJSON = function () {
        const out = { ...this };
        for (const k of Object.keys(out)) {
          if (typeof out[k] === 'function') delete out[k];
        }
        return out;
      };
      doc.save = async function () {
        this.updatedAt = new Date();
        const copy = this.toJSON();
        const idx = localStore[storeKey].findIndex((item) => String(item._id || item.id) === String(this._id));
        if (idx !== -1) localStore[storeKey][idx] = copy;
        else localStore[storeKey].push(copy);
        persistLocalStore();
        return this;
      };
      return doc;
    };

    const createCollectionRepo = (Model, storeKey) => ({
      async create(data, opts = {}) {
        if (isDatabaseConnected()) {
          try {
            const payload = { ...data };
            if (payload.id && !payload._id) payload._id = String(payload.id);
            if (opts.session) {
              const [created] = await Model.create([payload], { session: opts.session });
              return created;
            }
            return await Model.create(payload);
          } catch (err) {
            if (err.code === 11000 || err.name === 'ValidationError' || err.name === 'CastError' || !isConnectivityError(err)) {
              console.error(`[MongoDB ${storeKey} Create Error]:`, err.message);
              throw err;
            }
          }
        }
        const existing = localStore[storeKey].find((item) => item.userId && data.userId && String(item.userId) === String(data.userId));
        if (existing) {
          const dupError = new Error(`Duplicate userId in ${storeKey}`);
          dupError.code = 11000;
          throw dupError;
        }
        const payload = {
          ...data,
          _id: String(data._id || data.id || new mongoose.Types.ObjectId()),
          createdAt: new Date(),
          updatedAt: new Date()
        };
        payload.id = payload._id;
        localStore[storeKey].push(payload);
        persistLocalStore();
        return wrapProfile(payload, storeKey);
      },

      async findOne(filter = {}) {
        if (isDatabaseConnected()) {
          try {
            const doc = await Model.findOne(filter);
            if (doc) return doc;
            if (filter._id) {
              const legacy = await findByIdNativeFallback(Model, filter._id);
              if (legacy) return legacy;
            }
          } catch (err) {}
        }
        const found = localStore[storeKey].find((item) => matchesFilter(item, filter));
        return wrapProfile(found, storeKey);
      },

      async findById(id) {
        if (!id) return null;
        return this.findOne({ _id: String(id) });
      },

      async find(filter = {}) {
        if (isDatabaseConnected()) {
          try {
            return await Model.find(filter).sort({ createdAt: -1 });
          } catch (err) {}
        }
        return [...localStore[storeKey]]
          .filter((item) => matchesFilter(item, filter))
          .reverse()
          .map((item) => wrapProfile(item, storeKey));
      },

      async findOneAndUpdate(filter = {}, update = {}, opts = {}) {
        if (isDatabaseConnected()) {
          try {
            return await Model.findOneAndUpdate(filter, update, { new: true, ...opts });
          } catch (err) {
            if (!isConnectivityError(err)) {
              console.error(`[MongoDB ${storeKey} Update Error]:`, err.message);
              throw err;
            }
          }
        }
        let idx = localStore[storeKey].findIndex((item) => matchesFilter(item, filter));
        if (idx === -1 && opts.upsert) {
          const seed = {
            ...(update.$setOnInsert || {}),
            ...(filter.userId ? { userId: String(filter.userId) } : {}),
            ...(update.$set || {}),
            _id: String(new mongoose.Types.ObjectId()),
            createdAt: new Date(),
            updatedAt: new Date()
          };
          seed.id = seed._id;
          localStore[storeKey].push(seed);
          persistLocalStore();
          return wrapProfile(seed, storeKey);
        }
        if (idx === -1) return null;
        const setFields = update.$set || update;
        localStore[storeKey][idx] = { ...localStore[storeKey][idx], ...setFields, updatedAt: new Date() };
        persistLocalStore();
        return wrapProfile(localStore[storeKey][idx], storeKey);
      },

      async deleteById(id) {
        if (!id) return false;
        if (isDatabaseConnected()) {
          try {
            return await deleteModelDocById(Model, id);
          } catch (err) {
            if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
          }
        }
        if (isStrictProductionPersistence()) {
          throw createProductionDatabaseError(`${storeKey}.deleteById`);
        }
        const before = localStore[storeKey].length;
        localStore[storeKey] = localStore[storeKey].filter((item) => String(item._id || item.id) !== String(id));
        persistLocalStore();
        return localStore[storeKey].length < before;
      }
    });

    const repo = createCollectionRepo(Patient, 'patients');
    repo._createCollectionRepo = createCollectionRepo;
    return repo;
  })(),

  // --- DOCTORS (Role Profile Collection linked by userId) ---
  get doctors() {
    if (!this._doctorsRepo) {
      this._doctorsRepo = this.patients._createCollectionRepo(Doctor, 'doctors');
    }
    return this._doctorsRepo;
  },

  // --- HEALTH IDS ---
  healthIds: {
    async findOne(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          const query = {};
          if (filter.healthId) {
            if (typeof filter.healthId === 'string') {
              const clean = filter.healthId.toUpperCase().trim();
              query.healthId = clean;
            } else {
              query.healthId = filter.healthId;
            }
          } else if (filter.userId) {
            query.userId = String(filter.userId);
          } else if (filter.$or && Array.isArray(filter.$or)) {
            query.$or = filter.$or.map((cond) => {
              if (cond && typeof cond.healthId === 'string') {
                return { ...cond, healthId: cond.healthId.toUpperCase().trim() };
              }
              return cond;
            });
          }
          const res = await HealthId.findOne(query);
          if (res) return res;
        } catch (err) {}
      }

      const cleanHid = typeof filter.healthId === 'string' ? filter.healthId.toUpperCase().trim() : null;
      const targetUserId = filter.userId ? String(filter.userId) : null;

      const found = localStore.healthIds.find((h) => {
        if (cleanHid && h.healthId && String(h.healthId).toUpperCase().trim() === cleanHid) return true;
        if (targetUserId && String(h.userId) === targetUserId) return true;
        return false;
      });

      return wrapHealthIdDoc(found);
    },

    async findById(id) {
      if (!id) return null;
      return await this.findOne({ _id: String(id) });
    },

    async create(data, opts = {}) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...data };
          if (payload.id && !payload._id) {
            payload._id = String(payload.id);
          }
          if (opts.session) {
            const [created] = await HealthId.create([payload], { session: opts.session });
            return created;
          }
          return await HealthId.create(payload);
        } catch (err) {}
      }

      const payload = { ...data };
      payload._id = String(payload._id || payload.id || new mongoose.Types.ObjectId());
      payload.id = payload._id;
      payload.createdAt = new Date();
      payload.updatedAt = new Date();

      const wrapped = wrapHealthIdDoc(payload);
      localStore.healthIds.push(payload);
      persistLocalStore();
      return wrapped;
    },

    async deleteById(id) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          return await deleteModelDocById(HealthId, id);
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }
      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('healthIds.deleteById');
      }
      const before = localStore.healthIds.length;
      localStore.healthIds = localStore.healthIds.filter((h) => String(h._id || h.id) !== String(id));
      persistLocalStore();
      return localStore.healthIds.length < before;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await HealthId.find(filter);
        } catch (err) {}
      }
      return localStore.healthIds.filter((h) => matchesFilter(h, filter)).map(wrapHealthIdDoc);
    }
  },

  // --- APPOINTMENTS ---
  appointments: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...data };
          if (payload.id && !payload._id) payload._id = String(payload.id);
          return await Appointment.create(payload);
        } catch (err) {
          if (err.code === 11000 || err.name === 'ValidationError') {
            throw err;
          }
        }
      }

      const activeStatuses = ['Pending', 'Confirmed', 'Upcoming', 'In Consultation'];
      const shouldLockSlot = data.activeSlot !== false && activeStatuses.includes(data.status || 'Pending');
      if (shouldLockSlot) {
        const conflict = localStore.appointments.find(
          (a) =>
            String(a.doctorId) === String(data.doctorId) &&
            String(a.date) === String(data.date) &&
            String(a.time).trim().toLowerCase() === String(data.time).trim().toLowerCase() &&
            a.activeSlot !== false &&
            activeStatuses.includes(a.status)
        );
        if (conflict) {
          const dupError = new Error('This appointment slot is already booked.');
          dupError.code = 11000;
          throw dupError;
        }
      }

      const payload = {
        ...data,
        _id: String(data._id || data.id || new mongoose.Types.ObjectId()),
        activeSlot: shouldLockSlot,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      payload.id = payload._id;
      localStore.appointments.push(payload);
      persistLocalStore();
      return wrapAppointmentDoc(payload);
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Appointment.find(filter).sort({ date: -1, createdAt: -1 });
        } catch (err) {}
      }
      return [...localStore.appointments]
        .filter((a) => matchesFilter(a, filter))
        .reverse()
        .map(wrapAppointmentDoc);
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          const found = await Appointment.findOne({ _id: String(id) });
          if (found) return found;
          const legacy = await findByIdNativeFallback(Appointment, id);
          if (legacy) return legacy;
        } catch (err) {}
      }
      const found = localStore.appointments.find((a) => String(a._id || a.id) === String(id)) || null;
      return wrapAppointmentDoc(found);
    },

    async findOneAndUpdate(filter = {}, update = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Appointment.findOneAndUpdate(filter, update, { new: true });
        } catch (err) {
          if (err.code === 11000 || err.name === 'ValidationError' || err.name === 'CastError') throw err;
        }
      }
      const idx = localStore.appointments.findIndex((a) => matchesFilter(a, filter));
      if (idx === -1) return null;
      const setData = update.$set || update;
      const merged = { ...localStore.appointments[idx], ...setData, updatedAt: new Date() };
      if (merged.activeSlot === true) {
        const activeStatuses = ['Pending', 'Confirmed', 'Upcoming', 'In Consultation'];
        const conflict = localStore.appointments.find(
          (a, i) =>
            i !== idx &&
            String(a.doctorId) === String(merged.doctorId) &&
            String(a.date) === String(merged.date) &&
            String(a.time).trim().toLowerCase() === String(merged.time).trim().toLowerCase() &&
            a.activeSlot !== false &&
            activeStatuses.includes(a.status)
        );
        if (conflict) {
          const dupError = new Error('This appointment slot is already booked.');
          dupError.code = 11000;
          throw dupError;
        }
      }
      localStore.appointments[idx] = merged;
      persistLocalStore();
      return wrapAppointmentDoc(merged);
    },

    async deleteById(id) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          const res = await Appointment.deleteOne({ _id: String(id) });
          return res.deletedCount > 0;
        } catch (err) {}
      }
      const before = localStore.appointments.length;
      localStore.appointments = localStore.appointments.filter((a) => String(a._id || a.id) !== String(id));
      persistLocalStore();
      return localStore.appointments.length < before;
    }
  },

  // --- PRESCRIPTIONS ---
  prescriptions: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...data };
          if (payload.id && !payload._id) payload._id = String(payload.id);
          return await Prescription.create(payload);
        } catch (err) {}
      }
      const payload = { ...data, _id: String(data._id || data.id || new mongoose.Types.ObjectId()), createdAt: new Date() };
      localStore.prescriptions.push(payload);
      persistLocalStore();
      return payload;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Prescription.find(filter).sort({ date: -1, createdAt: -1 });
        } catch (err) {}
      }
      return [...localStore.prescriptions].filter((p) => matchesFilter(p, filter)).reverse();
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          return await Prescription.findOne({ _id: String(id) });
        } catch (err) {}
      }
      return localStore.prescriptions.find((p) => String(p._id || p.id) === String(id)) || null;
    },

    async deleteById(id) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          const res = await Prescription.deleteOne({ _id: String(id) });
          return res.deletedCount > 0;
        } catch (err) {}
      }
      const before = localStore.prescriptions.length;
      localStore.prescriptions = localStore.prescriptions.filter((p) => String(p._id || p.id) !== String(id));
      persistLocalStore();
      return localStore.prescriptions.length < before;
    }
  },

  // --- PHARMACY ORDERS ---
  pharmacyOrders: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...data };
          if (payload.id && !payload._id) payload._id = String(payload.id);
          return await PharmacyOrder.create(payload);
        } catch (err) {}
      }
      const payload = { ...data, _id: String(data._id || data.id || new mongoose.Types.ObjectId()), createdAt: new Date() };
      localStore.pharmacyOrders.push(payload);
      persistLocalStore();
      return payload;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await PharmacyOrder.find(filter).sort({ createdAt: -1 });
        } catch (err) {}
      }
      return [...localStore.pharmacyOrders].filter((o) => matchesFilter(o, filter)).reverse();
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          return await PharmacyOrder.findOne({ _id: String(id) });
        } catch (err) {}
      }
      return localStore.pharmacyOrders.find((p) => String(p._id || p.id) === String(id)) || null;
    },

    async deleteById(id) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          const res = await PharmacyOrder.deleteOne({ _id: String(id) });
          return res.deletedCount > 0;
        } catch (err) {}
      }
      const before = localStore.pharmacyOrders.length;
      localStore.pharmacyOrders = localStore.pharmacyOrders.filter((p) => String(p._id || p.id) !== String(id));
      persistLocalStore();
      return localStore.pharmacyOrders.length < before;
    }
  },

  // --- AMBULANCE REQUESTS ---
  ambulanceRequests: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...data };
          if (payload.id && !payload._id) payload._id = String(payload.id);
          return await AmbulanceRequest.create(payload);
        } catch (err) {}
      }
      const payload = { ...data, _id: String(data._id || data.id || new mongoose.Types.ObjectId()), createdAt: new Date() };
      localStore.ambulanceRequests.push(payload);
      persistLocalStore();
      return payload;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await AmbulanceRequest.find(filter).sort({ createdAt: -1 });
        } catch (err) {}
      }
      return [...localStore.ambulanceRequests].filter((r) => matchesFilter(r, filter)).reverse();
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          return await AmbulanceRequest.findOne({ _id: String(id) });
        } catch (err) {}
      }
      return localStore.ambulanceRequests.find((a) => String(a._id || a.id) === String(id)) || null;
    },

    async deleteById(id) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          const res = await AmbulanceRequest.deleteOne({ _id: String(id) });
          return res.deletedCount > 0;
        } catch (err) {}
      }
      const before = localStore.ambulanceRequests.length;
      localStore.ambulanceRequests = localStore.ambulanceRequests.filter((a) => String(a._id || a.id) !== String(id));
      persistLocalStore();
      return localStore.ambulanceRequests.length < before;
    }
  },

  // --- CONVERSATIONS ---
  conversations: {
    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Conversation.find(filter).sort({ lastUpdated: -1 });
        } catch (err) {}
      }
      return [...localStore.conversations].filter((c) => matchesFilter(c, filter)).reverse();
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          return await Conversation.findOne({ _id: String(id) });
        } catch (err) {}
      }
      return localStore.conversations.find((c) => String(c._id || c.id) === String(id)) || null;
    },

    async findOne(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Conversation.findOne(filter);
        } catch (err) {}
      }
      return localStore.conversations.find((c) => {
        if (filter._id && String(c._id || c.id) !== String(filter._id)) return false;
        if (filter.userId && String(c.userId) !== String(filter.userId)) return false;
        return true;
      }) || null;
    },

    async upsert(id, userId, data) {
      if (isDatabaseConnected()) {
        try {
          const existing = await Conversation.findOne({ _id: String(id) });
          if (existing && String(existing.userId) !== String(userId)) {
            throw new Error('Unauthorized conversation update');
          }
          const payload = { ...data, userId: String(userId), lastUpdated: new Date() };
          return await Conversation.findOneAndUpdate(
            { _id: String(id), userId: String(userId) },
            { $set: payload },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );
        } catch (err) {
          if (err.message === 'Unauthorized conversation update') throw err;
        }
      }
      const idx = localStore.conversations.findIndex((c) => String(c._id || c.id) === String(id));
      if (idx !== -1 && String(localStore.conversations[idx].userId) !== String(userId)) {
        throw new Error('Unauthorized conversation update');
      }
      const payload = { ...data, _id: String(id), id: String(id), userId: String(userId), lastUpdated: new Date() };
      if (idx !== -1) {
        localStore.conversations[idx] = { ...localStore.conversations[idx], ...payload };
      } else {
        localStore.conversations.push(payload);
      }
      persistLocalStore();
      return payload;
    },

    async deleteById(id, userId) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          const query = { _id: String(id) };
          if (userId) query.userId = String(userId);
          const res = await Conversation.deleteOne(query);
          return res.deletedCount > 0;
        } catch (err) {}
      }
      const before = localStore.conversations.length;
      localStore.conversations = localStore.conversations.filter(
        (c) => !(String(c._id || c.id) === String(id) && (!userId || String(c.userId) === String(userId)))
      );
      persistLocalStore();
      return localStore.conversations.length < before;
    },

    async deleteMany(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Conversation.deleteMany(filter);
        } catch (err) {}
      }
      const before = localStore.conversations.length;
      if (filter.userId) {
        localStore.conversations = localStore.conversations.filter(
          (c) => String(c.userId) !== String(filter.userId)
        );
      } else {
        localStore.conversations = [];
      }
      persistLocalStore();
      return { acknowledged: true, deletedCount: before - localStore.conversations.length };
    }
  },

  // --- MEDICAL REPORTS ---
  medicalReports: {
    resetTestReports() {
      localStore.medicalReports = [];
      persistLocalStore();
    },
    async create(data) {
      if (isDatabaseConnected()) {
        const payload = { ...data };
        if (payload.id && !payload._id) payload._id = String(payload.id);

        let existing = null;
        if (payload._id) {
          existing = await MedicalReport.findOne({ _id: String(payload._id) });
        }
        if (!existing && payload.patientId && payload.fileHash) {
          existing = await MedicalReport.findOne({
            patientId: String(payload.patientId),
            fileHash: String(payload.fileHash)
          });
        }

        if (existing) {
          if (payload.patientId && String(existing.patientId) !== String(payload.patientId)) {
            throw new Error('Unauthorized report update');
          }
          const updatePayload = { ...payload };
          delete updatePayload._id;
          return await MedicalReport.findOneAndUpdate(
            { _id: String(existing._id) },
            { $set: updatePayload },
            { new: true, runValidators: true }
          );
        }

        return await MedicalReport.create(payload);
      }

      const payload = {
        ...data,
        _id: String(data._id || data.id || new mongoose.Types.ObjectId()),
        createdAt: data.createdAt || new Date(),
        updatedAt: new Date()
      };
      let idx = localStore.medicalReports.findIndex(
        (m) => String(m._id || m.id) === String(payload._id)
      );
      if (idx < 0 && payload.patientId && payload.fileHash) {
        idx = localStore.medicalReports.findIndex(
          (m) =>
            String(m.patientId) === String(payload.patientId) &&
            payload.fileHash &&
            String(m.fileHash || '') === String(payload.fileHash)
        );
        if (idx >= 0) {
          payload._id = String(localStore.medicalReports[idx]._id || payload._id);
        }
      }
      if (idx >= 0) {
        if (
          payload.patientId &&
          localStore.medicalReports[idx].patientId &&
          String(localStore.medicalReports[idx].patientId) !== String(payload.patientId)
        ) {
          throw new Error('Unauthorized report update');
        }
        localStore.medicalReports[idx] = { ...localStore.medicalReports[idx], ...payload };
      } else {
        localStore.medicalReports.push(payload);
      }
      persistLocalStore();
      return localStore.medicalReports[idx >= 0 ? idx : localStore.medicalReports.length - 1];
    },

    async findByPatientAndHash(patientId, fileHash) {
      if (!patientId || !fileHash) return null;
      if (isDatabaseConnected()) {
        return await MedicalReport.findOne({
          patientId: String(patientId),
          fileHash: String(fileHash)
        });
      }
      return (
        localStore.medicalReports.find(
          (m) => String(m.patientId) === String(patientId) && String(m.fileHash || '') === String(fileHash)
        ) || null
      );
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await MedicalReport.find(filter).sort({ createdAt: -1 });
        } catch (err) {
          if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.find', err);
        }
      }
      if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.find');
      return [...localStore.medicalReports].filter(m => {
        if (filter.patientId && String(m.patientId) !== String(filter.patientId)) return false;
        if (filter['sharedWithDoctors.doctorId']) {
          const docId = filter['sharedWithDoctors.doctorId'];
          return Array.isArray(m.sharedWithDoctors) && m.sharedWithDoctors.some(d => String(d.doctorId) === String(docId));
        }
        return true;
      }).reverse();
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          const found = await MedicalReport.findOne({ _id: String(id) });
          if (found) return found;
          const legacy = await findByIdNativeFallback(MedicalReport, id);
          if (legacy) return legacy;
          if (isStrictProductionPersistence()) return null;
        } catch (err) {
          if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.findById', err);
        }
      }
      if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.findById');
      return localStore.medicalReports.find((m) => String(m._id || m.id) === String(id)) || null;
    },

    async findOne(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await MedicalReport.findOne(filter);
        } catch (err) {
          if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.findOne', err);
        }
      }
      if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.findOne');
      return localStore.medicalReports.find((m) => {
        if (filter._id && String(m._id || m.id) !== String(filter._id)) return false;
        if (filter.patientId && String(m.patientId) !== String(filter.patientId)) return false;
        if (filter.fileHash && String(m.fileHash || '') !== String(filter.fileHash)) return false;
        return true;
      }) || null;
    },

    async shareWithDoctor(reportId, patientId, doctorData) {
      if (isDatabaseConnected()) {
        try {
          const existingReport = await MedicalReport.findOne({ _id: String(reportId), patientId: String(patientId) });
          if (!existingReport) return null;
          const alreadyShared = Array.isArray(existingReport.sharedWithDoctors) &&
            existingReport.sharedWithDoctors.some((d) => String(d.doctorId) === String(doctorData.doctorId));
          if (alreadyShared) return existingReport;
          return await MedicalReport.findOneAndUpdate(
            { _id: String(reportId), patientId: String(patientId) },
            {
              $push: {
                sharedWithDoctors: {
                  doctorId: String(doctorData.doctorId),
                  doctorName: doctorData.doctorName || 'Doctor',
                  sharedAt: new Date(),
                  reviewStatus: 'Pending Review'
                }
              }
            },
            { new: true }
          );
        } catch (err) {
          if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.shareWithDoctor', err);
        }
      }
      if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.shareWithDoctor');
      const r = localStore.medicalReports.find(
        (m) => String(m._id || m.id) === String(reportId) && String(m.patientId) === String(patientId)
      );
      if (r) {
        r.sharedWithDoctors = r.sharedWithDoctors || [];
        if (!r.sharedWithDoctors.some((d) => String(d.doctorId) === String(doctorData.doctorId))) {
          r.sharedWithDoctors.push({
            doctorId: String(doctorData.doctorId),
            doctorName: doctorData.doctorName || 'Doctor',
            sharedAt: new Date(),
            reviewStatus: 'Pending Review'
          });
          persistLocalStore();
        }
      }
      return r;
    },

    async revokeDoctorAccess(reportId, patientId, doctorId) {
      if (isDatabaseConnected()) {
        try {
          return await MedicalReport.findOneAndUpdate(
            { _id: String(reportId), patientId: String(patientId) },
            { $pull: { sharedWithDoctors: { doctorId: String(doctorId) } } },
            { new: true }
          );
        } catch (err) {
          if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.revokeDoctorAccess', err);
        }
      }
      if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.revokeDoctorAccess');
      const r = localStore.medicalReports.find(
        (m) => String(m._id || m.id) === String(reportId) && String(m.patientId) === String(patientId)
      );
      if (r && Array.isArray(r.sharedWithDoctors)) {
        r.sharedWithDoctors = r.sharedWithDoctors.filter((d) => String(d.doctorId) !== String(doctorId));
        persistLocalStore();
      }
      return r;
    },

    async deleteById(id, patientId) {
      if (!id) return false;
      if (isDatabaseConnected()) {
        try {
          const query = { _id: String(id) };
          if (patientId) query.patientId = String(patientId);
          const res = await MedicalReport.deleteOne(query);
          return res.deletedCount > 0;
        } catch (err) {
          if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.deleteById', err);
        }
      }
      if (isStrictProductionPersistence()) throw createProductionDatabaseError('medicalReports.deleteById');
      const before = localStore.medicalReports.length;
      localStore.medicalReports = localStore.medicalReports.filter(
        (m) => !(String(m._id || m.id) === String(id) && (!patientId || String(m.patientId) === String(patientId)))
      );
      persistLocalStore();
      return localStore.medicalReports.length < before;
    }
  },

  // --- SESSIONS ---
  sessions: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          const payload = { ...data };
          if (payload.id && !payload._id) payload._id = String(payload.id);
          return await Session.create(payload);
        } catch (err) {}
      }
      const payload = { ...data, _id: String(data._id || data.id || new mongoose.Types.ObjectId()), createdAt: new Date() };
      const wrapped = wrapSessionDoc(payload);
      localStore.sessions.push(payload);
      persistLocalStore();
      return wrapped;
    },

    async findOne(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          const s = await Session.findOne(filter);
          if (s) return s;
        } catch (err) {}
      }
      const found = localStore.sessions.find((s) => {
        if (filter.sessionId && String(s.sessionId) !== String(filter.sessionId)) return false;
        if (filter.userId && String(s.userId) !== String(filter.userId)) return false;
        if (filter.isRevoked !== undefined && Boolean(s.isRevoked) !== Boolean(filter.isRevoked)) return false;
        return true;
      });
      return wrapSessionDoc(found);
    },

    async find(filter = {}, sort = { lastActive: -1 }) {
      if (isDatabaseConnected()) {
        try {
          return await Session.find(filter).sort(sort);
        } catch (err) {}
      }
      const matched = localStore.sessions.filter((s) => {
        if (filter.userId && String(s.userId) !== String(filter.userId)) return false;
        if (filter.isRevoked !== undefined && Boolean(s.isRevoked) !== Boolean(filter.isRevoked)) return false;
        return true;
      });
      return matched.map(wrapSessionDoc);
    },

    async updateOne(filter = {}, update = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Session.updateOne(filter, update);
        } catch (err) {}
      }
      const s = localStore.sessions.find((sess) => {
        if (filter.sessionId && String(sess.sessionId) !== String(filter.sessionId)) return false;
        if (filter.userId && String(sess.userId) !== String(filter.userId)) return false;
        return true;
      });
      if (s && update.$set) {
        Object.assign(s, update.$set);
        persistLocalStore();
        return { modifiedCount: 1 };
      }
      return { modifiedCount: 0 };
    },

    async updateMany(filter = {}, update = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Session.updateMany(filter, update);
        } catch (err) {}
      }
      let count = 0;
      for (const s of localStore.sessions) {
        if (filter.userId && String(s.userId) !== String(filter.userId)) continue;
        if (filter.isRevoked !== undefined && Boolean(s.isRevoked) !== Boolean(filter.isRevoked)) continue;
        if (filter.sessionId && filter.sessionId.$ne && String(s.sessionId) === String(filter.sessionId.$ne)) continue;
        if (update.$set) {
          Object.assign(s, update.$set);
          count++;
        }
      }
      if (count > 0) persistLocalStore();
      return { modifiedCount: count };
    },

    async deleteOne(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Session.deleteOne(filter);
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }
      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('sessions.deleteOne');
      }
      const before = localStore.sessions.length;
      localStore.sessions = localStore.sessions.filter((s) => {
        if (filter.sessionId && String(s.sessionId) === String(filter.sessionId)) return false;
        return true;
      });
      persistLocalStore();
      return { deletedCount: before - localStore.sessions.length };
    },

    async deleteMany(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await Session.deleteMany(filter);
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }
      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('sessions.deleteMany');
      }
      const before = localStore.sessions.length;
      localStore.sessions = localStore.sessions.filter((s) => !matchesFilter(s, filter));
      const deletedCount = before - localStore.sessions.length;
      if (deletedCount > 0) persistLocalStore();
      return { deletedCount };
    }
  },

  // --- AUDIT LOGS ---
  auditLogs: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          return await AuditLog.create(data);
        } catch (err) {}
      }
      const payload = {
        ...data,
        _id: String(data._id || `aud_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`),
        createdAt: new Date()
      };
      localStore.auditLogs.push(payload);
      if (localStore.auditLogs.length > 500) {
        localStore.auditLogs = localStore.auditLogs.slice(-500);
      }
      persistLocalStore();
      return payload;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await AuditLog.find(filter).sort({ createdAt: -1 }).limit(100);
        } catch (err) {}
      }
      return [...localStore.auditLogs]
        .filter((log) => matchesFilter(log, filter))
        .reverse()
        .slice(0, 100);
    }
  },

  // --- SUPPORT TICKETS ---
  supportTickets: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          return await SupportTicket.create(data);
        } catch (err) {}
      }
      const payload = {
        ...data,
        _id: String(data._id || `tkt_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`),
        ticketNumber: data.ticketNumber || `JVX-TKT-${Math.floor(100000 + Math.random() * 900000)}`,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      payload.id = payload._id;
      localStore.supportTickets.push(payload);
      persistLocalStore();
      return payload;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await SupportTicket.find(filter).sort({ createdAt: -1 }).limit(200);
        } catch (err) {}
      }
      return [...localStore.supportTickets]
        .filter((t) => matchesFilter(t, filter))
        .reverse()
        .slice(0, 200);
    },

    async findById(id) {
      if (!id) return null;
      if (isDatabaseConnected()) {
        try {
          return await SupportTicket.findOne({ _id: String(id) });
        } catch (err) {}
      }
      return localStore.supportTickets.find((t) => String(t._id || t.id) === String(id)) || null;
    },

    async findOneAndUpdate(filter, update) {
      if (isDatabaseConnected()) {
        try {
          return await SupportTicket.findOneAndUpdate(filter, update, { new: true });
        } catch (err) {}
      }
      const idx = localStore.supportTickets.findIndex((t) => matchesFilter(t, filter));
      if (idx === -1) return null;
      if (update.$set) {
        Object.assign(localStore.supportTickets[idx], update.$set, { updatedAt: new Date() });
      }
      persistLocalStore();
      return localStore.supportTickets[idx];
    }
  },

  // --- PLATFORM NOTIFICATIONS ---
  platformNotifications: {
    async create(data) {
      if (isDatabaseConnected()) {
        try {
          return await PlatformNotification.create(data);
        } catch (err) {}
      }
      const payload = {
        ...data,
        _id: String(data._id || `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`),
        createdAt: new Date(),
        updatedAt: new Date()
      };
      payload.id = payload._id;
      localStore.platformNotifications.push(payload);
      if (localStore.platformNotifications.length > 200) {
        localStore.platformNotifications = localStore.platformNotifications.slice(-200);
      }
      persistLocalStore();
      return payload;
    },

    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await PlatformNotification.find(filter).sort({ createdAt: -1 }).limit(100);
        } catch (err) {}
      }
      return [...localStore.platformNotifications]
        .filter((n) => matchesFilter(n, filter))
        .reverse()
        .slice(0, 100);
    },

    async findOneAndUpdate(filter, update) {
      if (isDatabaseConnected()) {
        try {
          return await PlatformNotification.findOneAndUpdate(filter, update, { new: true });
        } catch (err) {}
      }
      const idx = localStore.platformNotifications.findIndex((n) => matchesFilter(n, filter));
      if (idx === -1) return null;
      if (update.$set) {
        Object.assign(localStore.platformNotifications[idx], update.$set, { updatedAt: new Date() });
      }
      persistLocalStore();
      return localStore.platformNotifications[idx];
    },

    async deleteOne(filter) {
      if (isDatabaseConnected()) {
        try {
          const res = await PlatformNotification.deleteOne(filter);
          return res.deletedCount > 0;
        } catch (err) {}
      }
      const before = localStore.platformNotifications.length;
      localStore.platformNotifications = localStore.platformNotifications.filter((n) => !matchesFilter(n, filter));
      persistLocalStore();
      return localStore.platformNotifications.length < before;
    }
  },

  // --- SYSTEM SETTINGS ---
  systemSettings: {
    async get() {
      const defaults = {
        _id: 'global_platform_settings',
        maintenanceMode: false,
        maintenanceMessage: '',
        allowDoctorRegistration: true,
        allowPatientRegistration: true,
        requireNmcVerification: true,
        sessionTimeoutMinutes: 10080,
        updatedBy: ''
      };
      if (isDatabaseConnected()) {
        try {
          let doc = await SystemSetting.findOne({ _id: 'global_platform_settings' });
          if (!doc) {
            doc = await SystemSetting.create(defaults);
          }
          return doc;
        } catch (err) {}
      }
      if (localStore.systemSettings.length === 0) {
        localStore.systemSettings.push({ ...defaults, updatedAt: new Date() });
        persistLocalStore();
      }
      return localStore.systemSettings[0];
    },

    async update(updates = {}) {
      if (isDatabaseConnected()) {
        try {
          return await SystemSetting.findOneAndUpdate(
            { _id: 'global_platform_settings' },
            { $set: updates },
            { new: true, upsert: true }
          );
        } catch (err) {}
      }
      const current = await this.get();
      Object.assign(current, updates, { updatedAt: new Date() });
      persistLocalStore();
      return current;
    }
  },

  // --- AI DAILY USAGE AGGREGATION ---
  aiDailyUsage: {
    async find(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          return await AiDailyUsage.find(filter).sort({ dateKey: -1 }).limit(100).lean();
        } catch (err) {}
      }
      return [];
    }
  },

  // --- EMAIL OTP VERIFICATION STORE (HASHED, SINGLE-USE, TTL) ---
  otps: {
    async create(data) {
      const cleanEmail = normalizeEmailValue(data.email);
      const docPayload = {
        ...data,
        _id: String(data._id || new mongoose.Types.ObjectId()),
        email: cleanEmail,
        purpose: String(data.purpose || 'signup_verification').toLowerCase(),
        attempts: Number(data.attempts || 0),
        maxAttempts: Number(data.maxAttempts || 5),
        used: Boolean(data.used)
      };

      if (isDatabaseConnected()) {
        try {
          return await EmailOtp.create(docPayload);
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.create');
      }

      const copy = {
        ...docPayload,
        id: docPayload._id,
        createdAt: new Date(),
        updatedAt: new Date()
      };
      localStore.otps.push(copy);
      if (localStore.otps.length > 500) {
        localStore.otps = localStore.otps.slice(-500);
      }
      persistLocalStore();
      return copy;
    },

    async findLatest(email, purpose) {
      const cleanEmail = normalizeEmailValue(email);
      const cleanPurpose = purpose ? String(purpose).toLowerCase() : null;
      const filter = cleanPurpose ? { email: cleanEmail, purpose: cleanPurpose } : { email: cleanEmail };

      if (isDatabaseConnected()) {
        try {
          return await EmailOtp.findOne(filter).sort({ createdAt: -1 });
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.findLatest');
      }

      const matches = localStore.otps.filter((o) => matchesFilter(o, filter));
      return matches.length > 0 ? { ...matches[matches.length - 1] } : null;
    },

    async findLatestActive(email, purpose) {
      const cleanEmail = normalizeEmailValue(email);
      const cleanPurpose = purpose ? String(purpose).toLowerCase() : null;
      const filter = cleanPurpose
        ? { email: cleanEmail, purpose: cleanPurpose, used: false }
        : { email: cleanEmail, used: false };

      if (isDatabaseConnected()) {
        try {
          return await EmailOtp.findOne(filter).sort({ createdAt: -1 });
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.findLatestActive');
      }

      const matches = localStore.otps.filter((o) => matchesFilter(o, filter));
      return matches.length > 0 ? { ...matches[matches.length - 1] } : null;
    },

    async invalidatePending(email, purpose = null, reason = 'SUPERSEDED') {
      const cleanEmail = normalizeEmailValue(email);
      const filter = purpose
        ? { email: cleanEmail, purpose: String(purpose).toLowerCase(), used: false }
        : { email: cleanEmail, used: false };
      const now = new Date();

      if (isDatabaseConnected()) {
        try {
          const res = await EmailOtp.updateMany(filter, {
            $set: { used: true, invalidatedAt: now, invalidatedReason: reason }
          });
          return res.modifiedCount || 0;
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.invalidatePending');
      }

      let count = 0;
      localStore.otps = localStore.otps.map((o) => {
        if (matchesFilter(o, filter)) {
          count += 1;
          return { ...o, used: true, invalidatedAt: now, invalidatedReason: reason, updatedAt: now };
        }
        return o;
      });
      if (count > 0) persistLocalStore();
      return count;
    },

    async markUsedAtomic(otpId, reason = 'VERIFIED', maxAttempts = 5) {
      const now = new Date();
      const cap = Number(maxAttempts) || 5;
      if (isDatabaseConnected()) {
        try {
          return await EmailOtp.findOneAndUpdate(
            { _id: String(otpId), used: false, expiresAt: { $gt: now }, attempts: { $lt: cap } },
            { $set: { used: true, usedAt: now, invalidatedAt: now, invalidatedReason: reason } },
            { new: true }
          );
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.markUsedAtomic');
      }

      const idx = localStore.otps.findIndex(
        (o) =>
          String(o._id || o.id) === String(otpId) &&
          o.used === false &&
          (o.attempts || 0) < (o.maxAttempts || cap) &&
          new Date(o.expiresAt).getTime() > now.getTime()
      );
      if (idx === -1) return null;
      const updated = {
        ...localStore.otps[idx],
        used: true,
        usedAt: now,
        invalidatedAt: now,
        invalidatedReason: reason,
        updatedAt: now
      };
      localStore.otps[idx] = updated;
      persistLocalStore();
      return updated;
    },

    async recordFailedAttempt(otpId) {
      const now = new Date();
      if (isDatabaseConnected()) {
        try {
          const updated = await EmailOtp.findOneAndUpdate(
            { _id: String(otpId), used: false },
            { $inc: { attempts: 1 } },
            { new: true }
          );
          if (!updated) return null;
          if ((updated.attempts || 0) >= (updated.maxAttempts || 5)) {
            return await EmailOtp.findOneAndUpdate(
              { _id: String(otpId), used: false },
              { $set: { used: true, invalidatedAt: now, invalidatedReason: 'MAX_ATTEMPTS_EXCEEDED' } },
              { new: true }
            );
          }
          return updated;
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.recordFailedAttempt');
      }

      const idx = localStore.otps.findIndex((o) => String(o._id || o.id) === String(otpId) && o.used === false);
      if (idx === -1) return null;
      const current = localStore.otps[idx];
      const nextAttempts = (current.attempts || 0) + 1;
      const maxAttempts = current.maxAttempts || 5;
      const updated = {
        ...current,
        attempts: nextAttempts,
        ...(nextAttempts >= maxAttempts ? { used: true, invalidatedAt: now, invalidatedReason: 'MAX_ATTEMPTS_EXCEEDED' } : {}),
        updatedAt: now
      };
      localStore.otps[idx] = updated;
      persistLocalStore();
      return updated;
    },

    async findById(otpId) {
      const idStr = String(otpId || '').trim();
      if (!idStr) return null;
      if (isDatabaseConnected()) {
        try {
          return await EmailOtp.findById(idStr);
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }
      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.findById');
      }
      const found = localStore.otps.find((o) => String(o._id || o.id) === idStr);
      return found ? { ...found } : null;
    },

    async markRegistrationConsumedAtomic(otpId) {
      const idStr = String(otpId || '').trim();
      const now = new Date();
      if (!idStr) return null;

      if (isDatabaseConnected()) {
        try {
          return await EmailOtp.findOneAndUpdate(
            {
              _id: idStr,
              used: true,
              invalidatedReason: 'VERIFIED',
              registrationConsumedAt: null
            },
            { $set: { registrationConsumedAt: now } },
            { new: true }
          );
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }

      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.markRegistrationConsumedAtomic');
      }

      const idx = localStore.otps.findIndex(
        (o) =>
          String(o._id || o.id) === idStr &&
          o.used === true &&
          o.invalidatedReason === 'VERIFIED' &&
          !o.registrationConsumedAt
      );
      if (idx === -1) return null;
      const updated = {
        ...localStore.otps[idx],
        registrationConsumedAt: now,
        updatedAt: now
      };
      localStore.otps[idx] = updated;
      persistLocalStore();
      return updated;
    },

    async deleteMany(filter = {}) {
      if (isDatabaseConnected()) {
        try {
          const res = await EmailOtp.deleteMany(filter);
          return { deletedCount: res.deletedCount || 0 };
        } catch (err) {
          if (isStrictProductionPersistence() || !isConnectivityError(err)) throw err;
        }
      }
      if (isStrictProductionPersistence()) {
        throw createProductionDatabaseError('otps.deleteMany');
      }
      const before = localStore.otps.length;
      localStore.otps = localStore.otps.filter((o) => !matchesFilter(o, filter));
      const deletedCount = before - localStore.otps.length;
      if (deletedCount > 0) persistLocalStore();
      return { deletedCount };
    }
  }
};

const guardProductionRepository = (repo, repoName) => {
  if (!repo || typeof repo !== 'object') return repo;
  const guarded = {};
  for (const [fnName, fn] of Object.entries(repo)) {
    if (typeof fn !== 'function' || fnName.startsWith('reset') || fnName.startsWith('_')) {
      guarded[fnName] = fn;
      continue;
    }
    guarded[fnName] = async (...args) => {
      if (isStrictProductionPersistence() && !isDatabaseConnected()) {
        throw createProductionDatabaseError(`${repoName}.${fnName}`);
      }
      return await fn.apply(repo, args);
    };
  }
  return guarded;
};

for (const [repoName, repoObj] of Object.entries(MongoDb)) {
  MongoDb[repoName] = guardProductionRepository(repoObj, repoName);
}

module.exports = {
  MongoDb,
  db: MongoDb,
  connectDB,
  disconnectDB,
  isMongoConfigured,
  isDatabaseConnected,
  checkDatabaseHealth
};
