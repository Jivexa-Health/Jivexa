/**
 * JIVEXA Health OS — Safe Database Inventory, Verified Backup & Confirmation-Gated Reset
 *
 * Strictly enforces safety procedure:
 * 1. Connects to configured MongoDB URI without printing credentials.
 * 2. Lists all collections and document counts.
 * 3. Writes complete JSON backup (under ignored backup/ directory) and verifies readability & counts.
 * 4. REFUSES destructive deletion unless explicit `--execute-reset --confirm-db=<dbName>` flags
 *    are passed AND the backup verification file exists and validates cleanly.
 * 5. Clears records with deleteMany({}) ONLY — never drops collections or deletes indexes.
 *
 * Usage:
 *   node backend/scripts/backup-and-reset-db.js
 *     -> Inventory + full verified backup (READ-ONLY against MongoDB)
 *   node backend/scripts/backup-and-reset-db.js --execute-reset --confirm-db=test --backup-file=<path>
 *     -> Clears application documents after explicit operator approval, keeping indexes & schemas intact.
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB, checkDatabaseHealth, disconnectDB } = require('../src/config/db');
const { initializeSuperAdmin } = require('../src/services/adminBootstrapService');

const EXCLUDED_SYSTEM_PREFIXES = ['system.'];

const getSafeBackupDir = () => path.resolve(__dirname, '../backup');

const inspectDatabaseAndCreateBackup = async ({ backupDir = getSafeBackupDir() } = {}) => {
  const health = await checkDatabaseHealth();
  if (!health.connected || !mongoose.connection.db) {
    return {
      success: false,
      error: health.message || 'MongoDB Atlas is disconnected',
      health,
      environment: config.server.nodeEnv,
      maskedUri: config.db.getMaskedUri()
    };
  }

  const db = mongoose.connection.db;
  const dbName = db.databaseName;
  const rawCols = await db.listCollections().toArray();
  const collectionNames = rawCols
    .map((c) => c.name)
    .filter((name) => !EXCLUDED_SYSTEM_PREFIXES.some((prefix) => name.startsWith(prefix)))
    .sort();

  const inventory = [];
  const snapshotData = {};
  let totalDocuments = 0;

  for (const name of collectionNames) {
    const col = db.collection(name);
    const docs = await col.find({}).toArray();
    const count = docs.length;
    totalDocuments += count;
    inventory.push({ collection: name, documentCount: count });
    snapshotData[name] = docs;
  }

  let storageStats = null;
  try {
    const rawStats = await db.stats();
    storageStats = {
      collections: rawStats.collections ?? collectionNames.length,
      objects: rawStats.objects ?? totalDocuments,
      dataSizeBytes: rawStats.dataSize ?? null,
      storageSizeBytes: rawStats.storageSize ?? null,
      indexSizeBytes: rawStats.indexSize ?? null
    };
  } catch {
    storageStats = null;
  }

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const safeStamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFilePath = path.join(backupDir, `jivexa-db-backup-${dbName}-${safeStamp}.json`);

  const payload = {
    metadata: {
      service: 'JIVEXA Health OS',
      databaseName: dbName,
      environment: config.server.nodeEnv,
      createdAt: new Date().toISOString(),
      collectionCount: collectionNames.length,
      totalDocuments,
      inventory
    },
    collections: snapshotData
  };

  fs.writeFileSync(backupFilePath, JSON.stringify(payload, null, 2), 'utf8');

  // Verify backup file can be read & parsed cleanly and matches document counts
  const verified = verifyBackupFile(backupFilePath, dbName, inventory);
  if (!verified.valid) {
    throw new Error(`Backup verification failed: ${verified.reason}`);
  }

  return {
    success: true,
    databaseName: dbName,
    environment: config.server.nodeEnv,
    maskedUri: config.db.getMaskedUri(),
    collectionCount: collectionNames.length,
    totalDocuments,
    inventory,
    storageStats,
    backupFilePath,
    backupVerified: true,
    backupSizeBytes: fs.statSync(backupFilePath).size
  };
};

const verifyBackupFile = (backupFilePath, expectedDbName, expectedInventory = null) => {
  try {
    if (!backupFilePath || !fs.existsSync(backupFilePath)) {
      return { valid: false, reason: 'Backup file does not exist' };
    }
    const raw = fs.readFileSync(backupFilePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed?.metadata || !parsed?.collections) {
      return { valid: false, reason: 'Malformed backup structure' };
    }
    if (expectedDbName && parsed.metadata.databaseName !== expectedDbName) {
      return { valid: false, reason: `Backup database (${parsed.metadata.databaseName}) does not match target (${expectedDbName})` };
    }
    if (Array.isArray(expectedInventory)) {
      for (const item of expectedInventory) {
        const backedUpDocs = parsed.collections[item.collection];
        if (!Array.isArray(backedUpDocs) || backedUpDocs.length !== item.documentCount) {
          return { valid: false, reason: `Count mismatch for collection ${item.collection}` };
        }
      }
    }
    return { valid: true, metadata: parsed.metadata };
  } catch (err) {
    return { valid: false, reason: err.message };
  }
};

const executeConfirmedReset = async ({ confirmDb, backupFilePath, bootstrapSuperAdmin = true } = {}) => {
  const health = await checkDatabaseHealth();
  if (!health.connected || !mongoose.connection.db) {
    throw new Error('Cannot execute reset: MongoDB is not connected.');
  }

  const db = mongoose.connection.db;
  const dbName = db.databaseName;

  if (!confirmDb || confirmDb !== dbName) {
    throw new Error(`Confirmation aborted: --confirm-db (${confirmDb || 'missing'}) must exactly match active database (${dbName}).`);
  }

  const verification = verifyBackupFile(backupFilePath, dbName);
  if (!verification.valid) {
    throw new Error(`Confirmation aborted: Verified backup required before reset (${verification.reason}).`);
  }

  const rawCols = await db.listCollections().toArray();
  const collectionNames = rawCols
    .map((c) => c.name)
    .filter((name) => !EXCLUDED_SYSTEM_PREFIXES.some((prefix) => name.startsWith(prefix)))
    .sort();

  const beforeCounts = {};
  const deletedCounts = {};
  const afterCounts = {};

  for (const name of collectionNames) {
    const col = db.collection(name);
    beforeCounts[name] = await col.countDocuments();
    // Preserve schemas & indexes: delete documents only, never drop collection
    const delRes = await col.deleteMany({});
    deletedCounts[name] = delRes.deletedCount || 0;
    afterCounts[name] = await col.countDocuments();
  }

  let superAdminBootstrap = { initialized: false, reason: 'SKIPPED' };
  if (bootstrapSuperAdmin) {
    superAdminBootstrap = await initializeSuperAdmin();
  }

  return {
    success: true,
    databaseName: dbName,
    environment: config.server.nodeEnv,
    collectionsCleared: collectionNames,
    beforeCounts,
    deletedCounts,
    afterCounts,
    superAdminBootstrap
  };
};

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const shouldReset = args.includes('--execute-reset');
    const confirmArg = args.find((a) => a.startsWith('--confirm-db='));
    const backupArg = args.find((a) => a.startsWith('--backup-file='));
    const confirmDb = confirmArg ? confirmArg.split('=')[1] : '';
    const backupFile = backupArg ? backupArg.slice('--backup-file='.length) : '';

    config.validateEnv();
    await connectDB();

    if (!shouldReset) {
      const report = await inspectDatabaseAndCreateBackup();
      console.log('\n=========== JIVEXA DATABASE INVENTORY & BACKUP REPORT ===========');
      console.log(JSON.stringify(report, null, 2));
      console.log('==================================================================\n');
      await disconnectDB();
      process.exit(report.success ? 0 : 1);
    }

    const resetReport = await executeConfirmedReset({
      confirmDb,
      backupFilePath: backupFile
    });
    console.log('\n=========== JIVEXA DATABASE RESET EXECUTION REPORT ===========');
    console.log(JSON.stringify(resetReport, null, 2));
    console.log('==============================================================\n');
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[DB Backup/Reset Error]:', err.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}

module.exports = {
  inspectDatabaseAndCreateBackup,
  verifyBackupFile,
  executeConfirmedReset
};
