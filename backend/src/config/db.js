const mongoose = require('mongoose');
const config = require('./env');

const RECONNECT_MAX_BURST_ATTEMPTS = 6;
const RECONNECT_BASE_DELAY_MS = 2000;
const RECONNECT_MAX_DELAY_MS = 60000;
const PING_TIMEOUT_MS = 2500;

let connectPromise = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let totalDisconnects = 0;
let lastConnectedAt = null;
let lastDisconnectedAt = null;
let connectionError = null;
let listenersBound = false;
let isShuttingDown = false;

const maskSensitiveText = (msg = '') => {
  return String(msg || '')
    .replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, 'mongodb$1://***:***@')
    .replace(/password=[^&\s]+/gi, 'password=***');
};

const getMongoUri = () => {
  return config.db.mongoUri;
};

/**
 * Validate MongoDB URI format and ensure no empty or placeholder strings
 */
const isMongoConfigured = () => {
  return config.db.isConfigured();
};

/**
 * Calculate bounded exponential backoff delay (2s -> 4s -> 8s -> 16s -> 32s -> 60s)
 */
const getReconnectDelayMs = (attempt) => {
  const exp = Math.min(attempt, 5);
  return Math.min(RECONNECT_BASE_DELAY_MS * Math.pow(2, exp), RECONNECT_MAX_DELAY_MS);
};

const clearReconnectTimer = () => {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
};

/**
 * Bounded background reconnection scheduler for transient network or Atlas failover drops.
 * Stops automatically on graceful shutdown or unconfigured URIs; resets burst counter cleanly.
 */
const scheduleReconnect = () => {
  if (isShuttingDown || !config.db.isConfigured()) return;
  if (mongoose.connection.readyState === 1 || mongoose.connection.readyState === 2) return;
  if (connectPromise || reconnectTimer) return;

  if (reconnectAttempts >= RECONNECT_MAX_BURST_ATTEMPTS) {
    // Low-frequency recovery probe every 60s during prolonged outages instead of spinning
    const cooldownMs = RECONNECT_MAX_DELAY_MS;
    reconnectTimer = setTimeout(async () => {
      reconnectTimer = null;
      if (isShuttingDown) return;
      reconnectAttempts = 0;
      await connectDB().catch(() => null);
    }, cooldownMs);
    if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref();
    return;
  }

  const delayMs = getReconnectDelayMs(reconnectAttempts);
  reconnectAttempts += 1;
  console.warn(`[MongoDB] Scheduling reconnect attempt ${reconnectAttempts}/${RECONNECT_MAX_BURST_ATTEMPTS} in ${delayMs}ms...`);

  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (isShuttingDown) return;
    await connectDB().catch(() => null);
  }, delayMs);
  if (typeof reconnectTimer.unref === 'function') reconnectTimer.unref();
};

/**
 * Bind Mongoose connection lifecycle handlers once per process.
 */
const bindLifecycleListeners = () => {
  if (listenersBound) return;
  listenersBound = true;

  mongoose.connection.on('connected', () => {
    connectionError = null;
    reconnectAttempts = 0;
    lastConnectedAt = new Date().toISOString();
    clearReconnectTimer();
    console.log(`[MongoDB Lifecycle] Connected (DB: ${mongoose.connection.name || 'default'})`);
  });

  mongoose.connection.on('reconnected', () => {
    connectionError = null;
    reconnectAttempts = 0;
    lastConnectedAt = new Date().toISOString();
    clearReconnectTimer();
    console.log('[MongoDB Lifecycle] Reconnected cleanly to MongoDB Atlas.');
  });

  mongoose.connection.on('disconnected', () => {
    totalDisconnects += 1;
    lastDisconnectedAt = new Date().toISOString();
    if (!isShuttingDown) {
      console.warn('[MongoDB Lifecycle] Disconnected from MongoDB.');
      scheduleReconnect();
    }
  });

  mongoose.connection.on('error', (err) => {
    const safeMsg = maskSensitiveText(err?.message || 'Unknown MongoDB connection error');
    connectionError = safeMsg;
    console.error(`[MongoDB Lifecycle] Connection error: ${safeMsg}`);
  });
};

/**
 * Connect to MongoDB Atlas via Mongoose using a single managed connection pool.
 * Concurrent callers await the same in-flight promise instead of starting duplicate connections.
 */
const connectDB = async () => {
  bindLifecycleListeners();
  isShuttingDown = false;

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (connectPromise) {
    return connectPromise;
  }

  const mongoUri = getMongoUri();
  if (!mongoUri || !config.db.isConfigured()) {
    connectionError = 'Database URI is not configured or contains placeholder credentials';
    console.warn(`[MongoDB Warning] ${connectionError}. Please set a valid MONGO_URI in backend/.env`);
    return null;
  }

  const poolMax = parseInt(process.env.MONGO_MAX_POOL_SIZE, 10) || 20;
  const poolMin = Math.min(parseInt(process.env.MONGO_MIN_POOL_SIZE, 10) || 2, poolMax);

  connectionError = null;
  connectPromise = (async () => {
    try {
      const conn = await mongoose.connect(mongoUri, {
        maxPoolSize: poolMax,
        minPoolSize: poolMin,
        maxIdleTimeMS: 60000,
        serverSelectionTimeoutMS: parseInt(process.env.MONGO_SERVER_SELECTION_TIMEOUT_MS, 10) || 8000,
        connectTimeoutMS: 10000,
        socketTimeoutMS: 45000,
        waitQueueTimeoutMS: 10000,
        heartbeatFrequencyMS: 10000,
        retryWrites: true,
        retryReads: true,
        family: 4,
        autoIndex: !config.server.isProduction
      });

      connectionError = null;
      reconnectAttempts = 0;
      lastConnectedAt = new Date().toISOString();
      clearReconnectTimer();
      console.log(`[MongoDB Connected] DB: ${conn.connection.name} | Pool: ${poolMin}-${poolMax} (${config.db.getMaskedUri()})`);
      return conn.connection;
    } catch (error) {
      const safeMsg = maskSensitiveText(error?.message || 'Connection failed');
      connectionError = safeMsg;
      console.error(`[MongoDB Connection Error] Failed to connect: ${safeMsg}`);
      console.error('[MongoDB Hint] Verify Atlas Network Access IP allowlist (e.g. Render outbound IPs or 0.0.0.0/0), DNS SRV resolution, and URL-encoded credentials.');
      if (!isShuttingDown) {
        scheduleReconnect();
      }
      return null;
    } finally {
      connectPromise = null;
    }
  })();

  return connectPromise;
};

/**
 * Check whether database is actively connected
 */
const isDatabaseConnected = () => {
  return mongoose.connection.readyState === 1;
};

/**
 * Comprehensive health probe for health endpoints (bounded ping, zero credential/host exposure).
 */
const checkDatabaseHealth = async () => {
  const configured = config.db.isConfigured();
  const readyState = mongoose.connection.readyState;
  const stateMap = { 0: 'DISCONNECTED', 1: 'CONNECTED', 2: 'CONNECTING', 3: 'DISCONNECTING' };

  if (!configured) {
    return {
      configured: false,
      connected: false,
      readyState,
      database: 'MongoDB Atlas',
      state: 'UNCONFIGURED',
      message: 'Database URI is not configured',
      lastConnectedAt,
      lastDisconnectedAt,
      reconnectAttempts
    };
  }

  if (readyState !== 1 || !mongoose.connection.db) {
    return {
      configured: true,
      connected: false,
      readyState,
      database: 'MongoDB Atlas',
      state: stateMap[readyState] || 'DISCONNECTED',
      message: connectionError ? 'MongoDB connection unavailable' : 'MongoDB is not currently connected',
      lastConnectedAt,
      lastDisconnectedAt,
      reconnectAttempts
    };
  }

  let pingTimer = null;
  try {
    await Promise.race([
      mongoose.connection.db.admin().ping(),
      new Promise((_, reject) => {
        pingTimer = setTimeout(() => reject(new Error('Database health ping timeout')), PING_TIMEOUT_MS);
      })
    ]);
    return {
      configured: true,
      connected: true,
      readyState,
      database: 'MongoDB Atlas',
      state: 'CONNECTED',
      name: mongoose.connection.name || 'default',
      message: 'MongoDB Atlas connected and responsive',
      lastConnectedAt,
      lastDisconnectedAt,
      reconnectAttempts
    };
  } catch (pingErr) {
    return {
      configured: true,
      connected: false,
      readyState: mongoose.connection.readyState,
      database: 'MongoDB Atlas',
      state: 'UNRESPONSIVE',
      message: 'MongoDB ping failed or timed out',
      lastConnectedAt,
      lastDisconnectedAt,
      reconnectAttempts
    };
  } finally {
    if (pingTimer) clearTimeout(pingTimer);
  }
};

/**
 * Graceful shutdown handler (cancels pending reconnect timers and closes connection pool cleanly).
 */
const disconnectDB = async () => {
  isShuttingDown = true;
  clearReconnectTimer();

  if (connectPromise) {
    await connectPromise.catch(() => null);
  }

  if (mongoose.connection.readyState !== 0) {
    try {
      await mongoose.connection.close(false);
      console.log('[MongoDB] Connection closed gracefully.');
    } catch (err) {
      console.error('[MongoDB] Error during disconnection:', maskSensitiveText(err?.message));
    }
  }
};

const getConnectionDiagnostics = () => ({
  readyState: mongoose.connection.readyState,
  isShuttingDown,
  reconnectAttempts,
  totalDisconnects,
  lastConnectedAt,
  lastDisconnectedAt,
  hasPendingReconnect: Boolean(reconnectTimer),
  inFlightConnect: Boolean(connectPromise)
});

module.exports = {
  connectDB,
  disconnectDB,
  isMongoConfigured,
  isDatabaseConnected,
  checkDatabaseHealth,
  getConnectionDiagnostics,
  scheduleReconnect
};
