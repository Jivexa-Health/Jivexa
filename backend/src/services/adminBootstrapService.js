const bcrypt = require('bcryptjs');
const config = require('../config/env');
const { MongoDb } = require('./mongoDbService');
const { ADMIN_ROLES, getPermissionsForAdminRole } = require('../config/adminPermissions');
const { generateRoleId } = require('./otpService');
const { recordAuditLog } = require('./auditService');

/**
 * Secure Super Admin Bootstrap Service
 * Reads ADMIN_EMAIL and ADMIN_PASSWORD from environment variables only.
 * Never logs credentials, password hashes, or secrets.
 */
const initializeSuperAdmin = async ({ email, password, name } = {}) => {
  const adminEmail = String(email || config.admin?.email || '').trim().toLowerCase();
  const adminPassword = String(password || config.admin?.password || '').trim();
  const adminName = String(name || config.admin?.name || 'JIVEXA Super Admin').trim();

  if (!adminEmail || !adminPassword) {
    return { initialized: false, reason: 'ADMIN_CREDENTIALS_NOT_SET' };
  }

  if (!adminEmail.includes('@') || adminPassword.length < 8) {
    return { initialized: false, reason: 'INVALID_ADMIN_CREDENTIALS_FORMAT' };
  }

  try {
    const existing = await MongoDb.users.findOne({ email: adminEmail });
    if (existing) {
      let changed = false;
      if (existing.role !== 'ADMIN') {
        existing.role = 'ADMIN';
        changed = true;
      }
      if (existing.adminRole !== ADMIN_ROLES.SUPER_ADMIN) {
        existing.adminRole = ADMIN_ROLES.SUPER_ADMIN;
        existing.adminPermissions = getPermissionsForAdminRole(ADMIN_ROLES.SUPER_ADMIN);
        changed = true;
      }
      if (existing.accountStatus === 'SUSPENDED') {
        existing.accountStatus = 'ACTIVE';
        changed = true;
      }
      const matchesExistingPassword = await existing.matchPassword(adminPassword);
      if (!matchesExistingPassword) {
        const salt = await bcrypt.genSalt(12);
        existing.password = await bcrypt.hash(adminPassword, salt);
        existing.failedLoginAttempts = 0;
        existing.lockUntil = null;
        changed = true;
      }

      if (changed) {
        await existing.save();
        await recordAuditLog({
          actorId: existing._id || existing.id,
          actorRole: 'ADMIN',
          action: 'SUPER_ADMIN_SYNCED',
          targetType: 'User',
          targetId: existing._id || existing.id,
          details: { adminRole: ADMIN_ROLES.SUPER_ADMIN }
        });
      }

      return {
        initialized: true,
        action: changed ? 'updated' : 'verified',
        adminId: String(existing._id || existing.id)
      };
    }

    const salt = await bcrypt.genSalt(12);
    const hashedPassword = await bcrypt.hash(adminPassword, salt);

    const created = await MongoDb.users.create({
      roleId: generateRoleId('ADMIN'),
      name: adminName,
      email: adminEmail,
      password: hashedPassword,
      role: 'ADMIN',
      adminRole: ADMIN_ROLES.SUPER_ADMIN,
      adminPermissions: getPermissionsForAdminRole(ADMIN_ROLES.SUPER_ADMIN),
      emailVerified: true,
      verified: true,
      accountStatus: 'ACTIVE',
      notificationPreferences: { inApp: true, email: true, appointmentReminders: false },
      privacySettings: { shareHealthSummaryOnBooking: false, allowEmergencyLookup: false, consentLogsEnabled: true }
    });

    await recordAuditLog({
      actorId: created._id || created.id,
      actorRole: 'ADMIN',
      action: 'SUPER_ADMIN_INITIALIZED',
      targetType: 'User',
      targetId: created._id || created.id,
      details: { adminRole: ADMIN_ROLES.SUPER_ADMIN }
    });

    return {
      initialized: true,
      action: 'created',
      adminId: String(created._id || created.id)
    };
  } catch (error) {
    console.warn('[JIVEXA Admin Bootstrap Warning]:', error.message);
    return { initialized: false, reason: error.message };
  }
};

module.exports = { initializeSuperAdmin };
