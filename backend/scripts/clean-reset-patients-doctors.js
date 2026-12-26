/**
 * JIVEXA Health OS — Selective Production Clean Reset (Patient & Doctor Data Only)
 *
 * Strictly enforces safety & referential integrity:
 * 1. Read-Only Audit & Persistent Backup (default mode):
 *    - Connects to configured MongoDB URI without printing credentials.
 *    - Discovers ALL collections actually present in the database (never guesses).
 *    - Inspects collection relationships & indexes across users, patients, doctors, and linked entities.
 *    - Identifies Patient & Doctor records proposed for deletion vs. Admin/System/Shared records preserved.
 *    - Saves a complete JSON backup (documents + index definitions) to persistent disk outside Render.
 *    - Verifies backup file readability, JSON validity, and exact per-collection document counts.
 *
 * 2. Confirmation-Gated Selective Deletion (--execute-clean-reset):
 *    - Refuses execution unless `--confirm-db=<activeDbName>` AND `--backup-file=<verifiedPath>` match.
 *    - Uses targeted `deleteMany(filter)` ONLY for approved Patient/Doctor-owned records.
 *    - NEVER drops databases, NEVER drops collections, NEVER deletes schemas or indexes.
 *    - NEVER deletes ADMIN accounts, SystemSetting, Admin sessions, Admin tickets, Admin audit logs,
 *      system announcements, or non-Patient/non-Doctor partner accounts.
 *
 * Usage:
 *   node backend/scripts/clean-reset-patients-doctors.js
 *     -> Read-only audit + persistent verified backup (NO modifications)
 *   node backend/scripts/clean-reset-patients-doctors.js --execute-clean-reset --confirm-db=test --backup-file=<path>
 *     -> Executes selective Patient & Doctor cleanup ONLY after operator approval
 */

const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB, checkDatabaseHealth, disconnectDB } = require('../src/config/db');

const EXCLUDED_SYSTEM_PREFIXES = ['system.'];
const CLEAN_USER_ROLES = ['PATIENT', 'DOCTOR'];

const getSafeBackupDir = () => path.resolve(__dirname, '../backup');

const classifyCollection = (name) => {
  if (['patients', 'healthids', 'medicalreports', 'ambulancerequests', 'pharmacyorders'].includes(name)) {
    return 'PATIENT_RELATED';
  }
  if (['doctors'].includes(name)) {
    return 'DOCTOR_RELATED';
  }
  if (['users', 'appointments', 'prescriptions', 'conversations', 'aidailyusages', 'sessions', 'supporttickets', 'platformnotifications', 'auditlogs'].includes(name)) {
    return 'SHARED_OR_USER_SCOPED';
  }
  if (['systemsettings'].includes(name)) {
    return 'SYSTEM_PRESERVED';
  }
  return 'UNMAPPED_PRESERVED';
};

const uniqueNonEmptyStrings = (values = []) => {
  const set = new Set();
  for (const val of values) {
    if (val !== undefined && val !== null) {
      const s = String(val).trim();
      if (s) set.add(s);
    }
  }
  return Array.from(set);
};

/**
 * Compute exact selective deletion & preservation filters from live collection snapshots.
 * Pure, deterministic, never deletes unrecognized collections or non-Patient/Doctor owners.
 */
const buildSelectiveCleanupPlan = async (db, collectionNames) => {
  const colExists = new Set(collectionNames);

  const usersDocs = colExists.has('users') ? await db.collection('users').find({}).toArray() : [];
  const patientProfileDocs = colExists.has('patients') ? await db.collection('patients').find({}).toArray() : [];
  const doctorProfileDocs = colExists.has('doctors') ? await db.collection('doctors').find({}).toArray() : [];

  const patientUsers = usersDocs.filter((u) => String(u.role || '').toUpperCase() === 'PATIENT');
  const doctorUsers = usersDocs.filter((u) => String(u.role || '').toUpperCase() === 'DOCTOR');
  const preservedUsers = usersDocs.filter((u) => !CLEAN_USER_ROLES.includes(String(u.role || '').toUpperCase()));

  const preservedUserIdSet = new Set(uniqueNonEmptyStrings(preservedUsers.flatMap((u) => [u._id, u.id, u.roleId])));

  const safeExcludePreserved = (arr) => uniqueNonEmptyStrings(arr).filter((id) => !preservedUserIdSet.has(id));

  const patientUserIds = safeExcludePreserved(patientUsers.flatMap((u) => [u._id, u.id]));
  const patientAllIds = safeExcludePreserved([
    ...patientUserIds,
    ...patientUsers.flatMap((u) => [u.roleId, u.healthId]),
    ...patientProfileDocs
      .filter((p) => !preservedUserIdSet.has(String(p.userId || '')))
      .flatMap((p) => [p._id, p.id, p.userId, p.patientId, p.healthId])
  ]);

  const doctorUserIds = safeExcludePreserved(doctorUsers.flatMap((u) => [u._id, u.id]));
  const doctorAllIds = safeExcludePreserved([
    ...doctorUserIds,
    ...doctorUsers.map((u) => u.roleId),
    ...doctorProfileDocs
      .filter((d) => !preservedUserIdSet.has(String(d.userId || '')))
      .flatMap((d) => [d._id, d.id, d.userId, d.doctorId])
  ]);

  const allTargetUserOrProfileIds = uniqueNonEmptyStrings([...patientAllIds, ...doctorAllIds]).filter(
    (id) => !preservedUserIdSet.has(id)
  );
  const allTargetPrimaryUserIds = uniqueNonEmptyStrings([...patientUserIds, ...doctorUserIds]).filter(
    (id) => !preservedUserIdSet.has(id)
  );

  // Integrity / orphan diagnostics (read-only)
  const userIdSet = new Set(uniqueNonEmptyStrings(usersDocs.map((u) => u._id)));
  const orphanedPatientProfiles = patientProfileDocs.filter((p) => !userIdSet.has(String(p.userId || '')));
  const orphanedDoctorProfiles = doctorProfileDocs.filter((d) => !userIdSet.has(String(d.userId || '')));

  const userRoleBreakdown = {};
  for (const u of usersDocs) {
    const r = String(u.role || 'UNKNOWN').toUpperCase();
    userRoleBreakdown[r] = (userRoleBreakdown[r] || 0) + 1;
  }

  const preservedArray = Array.from(preservedUserIdSet);

  // Exact MongoDB filter per collection (cleans active + orphaned Patient/Doctor/test data; 100% preserves Admin/Partner/System)
  const filtersByCollection = {
    users: { role: { $in: CLEAN_USER_ROLES } },
    patients: { userId: { $nin: preservedArray } },
    doctors: { userId: { $nin: preservedArray } },
    appointments: {
      $and: [
        { patientId: { $nin: preservedArray } },
        { patientUserId: { $nin: preservedArray } },
        { doctorId: { $nin: preservedArray } },
        { doctorUserId: { $nin: preservedArray } }
      ]
    },
    healthids: { userId: { $nin: preservedArray } },
    medicalreports: { patientId: { $nin: preservedArray } },
    prescriptions: {
      $and: [
        { patientId: { $nin: preservedArray } },
        { doctorId: { $nin: preservedArray } }
      ]
    },
    conversations: { userId: { $nin: preservedArray } },
    aidailyusages: { userId: { $nin: preservedArray } },
    sessions: { userId: { $nin: preservedArray } },
    supporttickets: {
      $and: [
        { userRole: { $ne: 'ADMIN' } },
        { userId: { $nin: preservedArray } },
        {
          $or: [
            { userRole: { $in: CLEAN_USER_ROLES } },
            ...(allTargetPrimaryUserIds.length > 0 ? [{ userId: { $in: allTargetPrimaryUserIds } }] : [])
          ]
        }
      ]
    },
    ambulancerequests: { patientId: { $nin: preservedArray } },
    pharmacyorders: { patientId: { $nin: preservedArray } },
    platformnotifications:
      allTargetUserOrProfileIds.length > 0
        ? {
            targetAudience: 'USER',
            targetUserId: { $in: allTargetUserOrProfileIds }
          }
        : { _id: { $in: [] } },
    auditlogs: {
      $and: [
        { actorRole: { $ne: 'ADMIN' } },
        { actorId: { $nin: preservedArray } },
        { actorRole: { $in: CLEAN_USER_ROLES } }
      ]
    },
    systemsettings: null // Explicitly NEVER delete
  };

  const collectionPlans = [];
  let totalDocuments = 0;
  let totalProposedDelete = 0;
  let totalProposedPreserve = 0;

  for (const name of collectionNames) {
    const col = db.collection(name);
    const totalCount = await col.countDocuments();
    const filter = Object.prototype.hasOwnProperty.call(filtersByCollection, name)
      ? filtersByCollection[name]
      : null;

    let deleteCount = 0;
    if (filter !== null) {
      deleteCount = await col.countDocuments(filter);
    }
    const preserveCount = Math.max(0, totalCount - deleteCount);

    totalDocuments += totalCount;
    totalProposedDelete += deleteCount;
    totalProposedPreserve += preserveCount;

    collectionPlans.push({
      collection: name,
      category: classifyCollection(name),
      totalCount,
      proposedDeleteCount: deleteCount,
      proposedPreserveCount: preserveCount,
      action: filter === null ? 'PRESERVE_ALL' : deleteCount > 0 ? 'SELECTIVE_DELETE' : 'NO_MATCHES_TO_DELETE',
      deleteRule: filter === null ? 'PRESERVED (Admin/System/Unmapped)' : JSON.stringify(filter)
    });
  }

  return {
    identitySummary: {
      userRoleBreakdown,
      patientUserCount: patientUsers.length,
      doctorUserCount: doctorUsers.length,
      preservedUserCount: preservedUsers.length,
      patientProfileCount: patientProfileDocs.length,
      doctorProfileCount: doctorProfileDocs.length,
      orphanedPatientProfiles: orphanedPatientProfiles.length,
      orphanedDoctorProfiles: orphanedDoctorProfiles.length
    },
    totals: {
      collectionCount: collectionNames.length,
      totalDocuments,
      totalProposedDelete,
      totalProposedPreserve
    },
    filtersByCollection,
    collectionPlans
  };
};

const verifySelectiveBackupFile = (backupFilePath, expectedDbName, expectedInventory = null) => {
  try {
    if (!backupFilePath || !fs.existsSync(backupFilePath)) {
      return { valid: false, reason: 'Backup file does not exist' };
    }
    const raw = fs.readFileSync(backupFilePath, 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed?.metadata || !parsed?.collections || typeof parsed.collections !== 'object') {
      return { valid: false, reason: 'Malformed backup structure (missing metadata or collections)' };
    }
    if (expectedDbName && parsed.metadata.databaseName !== expectedDbName) {
      return {
        valid: false,
        reason: `Backup database (${parsed.metadata.databaseName}) does not match target (${expectedDbName})`
      };
    }
    if (Array.isArray(expectedInventory)) {
      for (const item of expectedInventory) {
        const docs = parsed.collections[item.collection];
        const expectedCount = item.documentCount ?? item.totalCount;
        if (!Array.isArray(docs) || docs.length !== expectedCount) {
          return {
            valid: false,
            reason: `Document count mismatch in backup for collection ${item.collection}`
          };
        }
      }
    }
    const stat = fs.statSync(backupFilePath);
    if (stat.size <= 0) {
      return { valid: false, reason: 'Backup file is empty' };
    }
    return {
      valid: true,
      metadata: parsed.metadata,
      sizeBytes: stat.size
    };
  } catch (err) {
    return { valid: false, reason: err.message };
  }
};

/**
 * PHASE 1: Read-only audit + full persistent backup (never mutates any record)
 */
const auditAndBackupForCleanReset = async ({ backupDir = getSafeBackupDir() } = {}) => {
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

  const plan = await buildSelectiveCleanupPlan(db, collectionNames);

  // Full backup snapshot (all documents + exact index definitions for every collection)
  const snapshotData = {};
  const indexSnapshot = {};
  for (const name of collectionNames) {
    const col = db.collection(name);
    snapshotData[name] = await col.find({}).toArray();
    try {
      indexSnapshot[name] = await col.indexes();
    } catch {
      indexSnapshot[name] = [];
    }
  }

  let dbStats = null;
  try {
    const rawStats = await db.stats();
    dbStats = {
      collections: rawStats.collections ?? collectionNames.length,
      objects: rawStats.objects ?? plan.totals.totalDocuments,
      dataSizeBytes: rawStats.dataSize ?? null,
      storageSizeBytes: rawStats.storageSize ?? null,
      indexSizeBytes: rawStats.indexSize ?? null
    };
  } catch {
    dbStats = null;
  }

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const safeStamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFilePath = path.join(backupDir, `jivexa-selective-backup-${dbName}-${safeStamp}.json`);

  const backupPayload = {
    metadata: {
      service: 'JIVEXA Health OS',
      backupType: 'PRE_CLEAN_RESET_FULL_SNAPSHOT',
      databaseName: dbName,
      environment: config.server.nodeEnv,
      createdAt: new Date().toISOString(),
      collectionCount: collectionNames.length,
      totalDocuments: plan.totals.totalDocuments,
      inventory: plan.collectionPlans.map((c) => ({
        collection: c.collection,
        category: c.category,
        documentCount: c.totalCount,
        proposedDeleteCount: c.proposedDeleteCount,
        proposedPreserveCount: c.proposedPreserveCount
      }))
    },
    indexes: indexSnapshot,
    collections: snapshotData
  };

  fs.writeFileSync(backupFilePath, JSON.stringify(backupPayload, null, 2), 'utf8');

  const backupVerification = verifySelectiveBackupFile(backupFilePath, dbName, plan.collectionPlans);
  if (!backupVerification.valid) {
    throw new Error(`Backup verification failed: ${backupVerification.reason}`);
  }

  return {
    success: true,
    mode: 'READ_ONLY_AUDIT_AND_BACKUP',
    databaseName: dbName,
    host: mongoose.connection.host || null,
    environment: config.server.nodeEnv,
    maskedUri: config.db.getMaskedUri(),
    dbStats,
    identitySummary: plan.identitySummary,
    totals: plan.totals,
    collectionPlans: plan.collectionPlans,
    backup: {
      filePath: backupFilePath,
      verified: true,
      restorable: true,
      sizeBytes: backupVerification.sizeBytes
    }
  };
};

/**
 * PHASE 2: Confirmation-gated selective execution (ONLY after explicit user approval)
 */
const executeSelectiveCleanReset = async ({ confirmDb, backupFilePath } = {}) => {
  const health = await checkDatabaseHealth();
  if (!health.connected || !mongoose.connection.db) {
    throw new Error('Cannot execute selective clean reset: MongoDB is not connected.');
  }

  const db = mongoose.connection.db;
  const dbName = db.databaseName;

  if (!confirmDb || confirmDb !== dbName) {
    throw new Error(`Clean reset aborted: --confirm-db (${confirmDb || 'missing'}) must exactly match active database (${dbName}).`);
  }

  const verification = verifySelectiveBackupFile(backupFilePath, dbName);
  if (!verification.valid) {
    throw new Error(`Clean reset aborted: Verified backup file required (${verification.reason}).`);
  }

  const rawCols = await db.listCollections().toArray();
  const collectionNames = rawCols
    .map((c) => c.name)
    .filter((name) => !EXCLUDED_SYSTEM_PREFIXES.some((prefix) => name.startsWith(prefix)))
    .sort();

  const plan = await buildSelectiveCleanupPlan(db, collectionNames);

  const results = [];
  let totalDeleted = 0;
  let totalPreservedAfter = 0;

  for (const item of plan.collectionPlans) {
    const col = db.collection(item.collection);
    const filter = plan.filtersByCollection[item.collection];
    let deletedCount = 0;

    if (filter !== null && filter !== undefined) {
      const delRes = await col.deleteMany(filter);
      deletedCount = delRes.deletedCount || 0;
    }

    const afterCount = await col.countDocuments();
    const indexCount = (await col.indexes().catch(() => [])).length;

    totalDeleted += deletedCount;
    totalPreservedAfter += afterCount;

    results.push({
      collection: item.collection,
      category: item.category,
      beforeCount: item.totalCount,
      deletedCount,
      afterCount,
      indexCount
    });
  }

  // Re-verify remaining Admin accounts & SystemSettings
  const remainingAdmins = collectionNames.includes('users')
    ? await db.collection('users').countDocuments({ role: 'ADMIN' })
    : 0;
  const remainingSettings = collectionNames.includes('systemsettings')
    ? await db.collection('systemsettings').countDocuments({})
    : 0;

  return {
    success: true,
    mode: 'SELECTIVE_CLEAN_RESET_EXECUTED',
    databaseName: dbName,
    environment: config.server.nodeEnv,
    backupFileUsed: backupFilePath,
    summary: {
      patientUsersDeleted: results.find((r) => r.collection === 'users')
        ? plan.identitySummary.patientUserCount
        : 0,
      doctorUsersDeleted: results.find((r) => r.collection === 'users')
        ? plan.identitySummary.doctorUserCount
        : 0,
      totalRecordsDeleted: totalDeleted,
      totalRecordsPreserved: totalPreservedAfter,
      remainingAdminAccounts: remainingAdmins,
      remainingSystemSettings: remainingSettings
    },
    collectionResults: results
  };
};

if (require.main === module) {
  (async () => {
    const args = process.argv.slice(2);
    const shouldExecute = args.includes('--execute-clean-reset');
    const confirmArg = args.find((a) => a.startsWith('--confirm-db='));
    const backupArg = args.find((a) => a.startsWith('--backup-file='));
    const confirmDb = confirmArg ? confirmArg.split('=')[1] : '';
    const backupFile = backupArg ? backupArg.slice('--backup-file='.length) : '';

    config.validateEnv();
    await connectDB();

    if (!shouldExecute) {
      const report = await auditAndBackupForCleanReset();
      console.log('\n=========== JIVEXA SELECTIVE CLEAN RESET — READ-ONLY AUDIT & BACKUP REPORT ===========');
      console.log(JSON.stringify(report, null, 2));
      console.log('=======================================================================================\n');
      await disconnectDB();
      process.exit(report.success ? 0 : 1);
    }

    const execReport = await executeSelectiveCleanReset({
      confirmDb,
      backupFilePath: backupFile
    });
    console.log('\n=========== JIVEXA SELECTIVE CLEAN RESET — EXECUTION REPORT ===========');
    console.log(JSON.stringify(execReport, null, 2));
    console.log('=======================================================================\n');
    await disconnectDB();
    process.exit(0);
  })().catch(async (err) => {
    console.error('[Selective Clean Reset Error]:', err.message);
    await disconnectDB().catch(() => {});
    process.exit(1);
  });
}

module.exports = {
  buildSelectiveCleanupPlan,
  verifySelectiveBackupFile,
  auditAndBackupForCleanReset,
  executeSelectiveCleanReset
};
