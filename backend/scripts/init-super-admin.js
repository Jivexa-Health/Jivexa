/**
 * CLI Script: Initialize or Sync JIVEXA Super Admin from Environment Variables
 *
 * Usage:
 *   Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env or environment, then run:
 *   node backend/scripts/init-super-admin.js
 */

const config = require('../src/config/env');
const { connectDB, disconnectDB, isMongoConfigured } = require('../src/config/db');
const { initializeSuperAdmin } = require('../src/services/adminBootstrapService');

(async () => {
  try {
    if (!config.admin.isConfigured()) {
      console.error('Error: ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) must be set in environment variables.');
      process.exit(1);
    }

    if (isMongoConfigured()) {
      await connectDB();
    }

    const result = await initializeSuperAdmin();
    if (result.initialized) {
      console.log(`Super Admin initialization succeeded (action: ${result.action}, id: ${result.adminId}).`);
    } else {
      console.error(`Super Admin initialization skipped/failed (reason: ${result.reason}).`);
      process.exit(1);
    }
  } catch (err) {
    console.error('Super Admin CLI error:', err.message);
    process.exit(1);
  } finally {
    await disconnectDB().catch(() => {});
    process.exit(0);
  }
})();
