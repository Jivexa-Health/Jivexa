/**
 * JIVEXA Health OS — Safe Idempotent Role-Collection Migration & Audit Script
 *
 * Inspects existing MongoDB Atlas / Resilient Store collections (`users`, `patients`, `doctors`,
 * `appointments`, `medicalreports`, `auditlogs`) and safely backfills missing linked records in
 * `patients` and `doctors` without overwriting valid existing profiles or deleting any data.
 *
 * Usage:
 *   node backend/scripts/migrate-users-to-role-collections.js            # Dry-run inspection report
 *   node backend/scripts/migrate-users-to-role-collections.js --apply    # Apply idempotent creation
 */

const crypto = require('crypto');
const mongoose = require('mongoose');
const config = require('../src/config/env');
const { connectDB, isDatabaseConnected, disconnectDB } = require('../src/config/db');
const { MongoDb } = require('../src/services/mongoDbService');

const generateBackfillUserId = () => `JIV-USER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

const runIdentityMigration = async ({ dryRun = true } = {}) => {
  const report = {
    mode: dryRun ? 'DRY_RUN' : 'APPLY',
    timestamp: new Date().toISOString(),
    databaseConnected: isDatabaseConnected(),
    collectionsDiscovered: [],
    countsBefore: {},
    duplicateEmails: [],
    ambiguousRecords: [],
    orphanedPatients: [],
    orphanedDoctors: [],
    patientsCreated: 0,
    patientsSkippedExisting: 0,
    doctorsCreated: 0,
    doctorsSkippedExisting: 0,
    usersIdentityBackfilled: 0,
    appointmentsLinked: 0
  };

  if (isDatabaseConnected()) {
    try {
      const cols = await mongoose.connection.db.listCollections().toArray();
      report.collectionsDiscovered = cols.map((c) => c.name).sort();
    } catch (_) {}
  }

  const [allUsers, existingPatients, existingDoctors, allAppts, allReports, allAuditLogs] = await Promise.all([
    MongoDb.users.find({}),
    MongoDb.patients.find({}),
    MongoDb.doctors.find({}),
    MongoDb.appointments.find({}),
    MongoDb.medicalReports.find({}),
    MongoDb.auditLogs.find({})
  ]);

  report.countsBefore = {
    users: (allUsers || []).length,
    patients: (existingPatients || []).length,
    doctors: (existingDoctors || []).length,
    appointments: (allAppts || []).length,
    healthrecords: (allReports || []).length,
    auditlogs: (allAuditLogs || []).length
  };

  const userIdsSet = new Set((allUsers || []).map((u) => String(u._id || u.id)));
  const emailTracker = new Map();

  for (const u of allUsers || []) {
    const cleanEmail = String(u.email || '').trim().toLowerCase();
    if (!cleanEmail) continue;
    if (!emailTracker.has(cleanEmail)) emailTracker.set(cleanEmail, []);
    emailTracker.get(cleanEmail).push(String(u._id || u.id));
  }
  for (const [em, ids] of emailTracker.entries()) {
    if (ids.length > 1) {
      report.duplicateEmails.push({ email: em, userIds: ids });
    }
  }

  for (const p of existingPatients || []) {
    if (!userIdsSet.has(String(p.userId))) {
      report.orphanedPatients.push({ profileId: String(p._id || p.id), userId: String(p.userId), email: p.email || '' });
    }
  }
  for (const d of existingDoctors || []) {
    if (!userIdsSet.has(String(d.userId))) {
      report.orphanedDoctors.push({ profileId: String(d._id || d.id), userId: String(d.userId), email: d.email || '' });
    }
  }

  const patientByUserId = new Map((existingPatients || []).map((p) => [String(p.userId), p]));
  const doctorByUserId = new Map((existingDoctors || []).map((d) => [String(d.userId), d]));

  const duplicateEmailSet = new Set(report.duplicateEmails.map((d) => d.email));

  for (const u of allUsers || []) {
    const uid = String(u._id || u.id);
    const role = String(u.role || '').trim().toUpperCase();
    const cleanEmail = String(u.email || '').trim().toLowerCase();
    const hasDoctorCreds = Boolean(u.professionalDetails?.nmcRegistrationNumber || u.doctorVerification?.status);

    // Idempotently backfill missing userId, normalizedEmail, roles[], roleStatuses (skip email normalization if email is duplicated so Admin resolves conflict manually)
    const needsIdentityPatch =
      !u.userId ||
      (!u.normalizedEmail && cleanEmail && !duplicateEmailSet.has(cleanEmail)) ||
      !Array.isArray(u.roles) ||
      u.roles.length === 0 ||
      !u.roleStatuses;
    if (needsIdentityPatch) {
      if (!dryRun) {
        const loadedUser = await MongoDb.users.findById(uid);
        if (loadedUser) {
          if (!loadedUser.userId) loadedUser.userId = generateBackfillUserId();
          if (!loadedUser.normalizedEmail && cleanEmail && !duplicateEmailSet.has(cleanEmail)) {
            loadedUser.normalizedEmail = cleanEmail;
          }
          if (!Array.isArray(loadedUser.roles) || loadedUser.roles.length === 0) {
            loadedUser.roles = [role || 'PATIENT'];
          }
          if (!loadedUser.roleStatuses) {
            loadedUser.roleStatuses = {
              [role || 'PATIENT']:
                role === 'DOCTOR' ? (loadedUser.doctorVerification?.status || 'PENDING') : 'ACTIVE'
            };
          }
          await loadedUser.save().catch(() => {});
        }
      }
      report.usersIdentityBackfilled++;
    }

    if (role === 'ADMIN' || role === 'PHARMACY' || role === 'AMBULANCE_PARTNER') {
      continue;
    }

    if (role !== 'PATIENT' && role !== 'DOCTOR') {
      report.ambiguousRecords.push({
        userId: uid,
        email: u.email,
        reason: `Unrecognized role '${u.role}' requires manual reconciliation`
      });
      continue;
    }

    if (role === 'PATIENT' && hasDoctorCreds) {
      report.ambiguousRecords.push({
        userId: uid,
        email: u.email,
        reason: 'User has role PATIENT alongside doctor verification/NMC metadata'
      });
      continue;
    }

    if (role === 'PATIENT') {
      if (patientByUserId.has(uid)) {
        report.patientsSkippedExisting++;
        continue;
      }
      const payload = {
        userId: uid,
        patientId: u.roleId || '',
        healthId: u.healthId || '',
        fullName: u.fullName || u.name || '',
        email: String(u.email || '').toLowerCase().trim(),
        dateOfBirth: u.dob || '',
        gender: u.gender || '',
        phone: u.phone || '',
        address: u.address || '',
        bloodGroup: '',
        emergencyContacts: [],
        allergies: [],
        medicalProfile: { age: u.age ?? null }
      };
      if (!dryRun) {
        const created = await MongoDb.patients.create(payload);
        patientByUserId.set(uid, created);
      }
      report.patientsCreated++;
    } else if (role === 'DOCTOR') {
      if (doctorByUserId.has(uid)) {
        report.doctorsSkippedExisting++;
        continue;
      }
      const prof = u.professionalDetails || {};
      const verif = u.doctorVerification || {};
      const payload = {
        userId: uid,
        doctorId: u.roleId || '',
        fullName: u.fullName || u.name || '',
        email: String(u.email || '').toLowerCase().trim(),
        phone: u.phone || '',
        specialization: prof.specialization || 'General Physician',
        qualification: prof.qualifications || prof.qualification || '',
        medicalRegistrationNumber: verif.nmcRegistrationNumber || prof.nmcRegistrationNumber || '',
        registrationAuthority: verif.stateMedicalCouncil || prof.stateMedicalCouncil || 'State Medical Council',
        experience: Number(prof.experienceYears ?? prof.experience ?? 0),
        consultationFee: Number(prof.consultationFee ?? 500),
        clinicName: prof.clinicName || '',
        clinicAddress: prof.clinicAddress || '',
        city: prof.city || '',
        state: prof.state || '',
        pincode: prof.pincode || '',
        ...(prof.location?.coordinates?.length === 2 ? { location: prof.location } : {}),
        consultationTypes: Array.isArray(prof.consultationTypes) && prof.consultationTypes.length > 0 ? prof.consultationTypes : ['In-Person', 'Video'],
        availableDays: Array.isArray(prof.availableDays) && prof.availableDays.length > 0 ? prof.availableDays : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        availableSlots: Array.isArray(prof.availableSlots) && prof.availableSlots.length > 0 ? prof.availableSlots : ['09:00 AM', '09:30 AM', '10:00 AM', '10:30 AM', '11:30 AM', '02:00 PM', '03:30 PM', '05:00 PM'],
        availabilityText: prof.availabilityText || '',
        slotDurationMinutes: Number(prof.slotDurationMinutes) || 30,
        about: prof.about || '',
        languages: Array.isArray(prof.languages) && prof.languages.length > 0 ? prof.languages : ['English'],
        avatarUrl: u.avatarUrl || prof.avatarUrl || '',
        verificationStatus: verif.status || (u.accountStatus === 'VERIFIED' ? 'APPROVED' : 'PENDING'),
        verificationHistory: Array.isArray(verif.verificationHistory) ? verif.verificationHistory : [],
        approvedAt: verif.verifiedAt || null,
        approvedBy: verif.verifiedBy || '',
        approvedByName: verif.verifiedByName || '',
        rejectionReason: verif.rejectionReason || '',
        requestedInfoReason: verif.requestedInfoReason || '',
        infoRequestedAt: verif.infoRequestedAt || null
      };
      if (!dryRun) {
        const created = await MongoDb.doctors.create(payload);
        doctorByUserId.set(uid, created);
      }
      report.doctorsCreated++;
    }
  }

  for (const appt of allAppts || []) {
    const needsLink = !appt.patientUserId || !appt.doctorUserId;
    if (!needsLink) continue;
    const pUserOk = userIdsSet.has(String(appt.patientId));
    const dUserOk = userIdsSet.has(String(appt.doctorId));
    if (!pUserOk || !dUserOk) continue;

    if (!dryRun) {
      const pProf = patientByUserId.get(String(appt.patientId));
      const dProf = doctorByUserId.get(String(appt.doctorId));
      await MongoDb.appointments
        .findOneAndUpdate(
          { _id: String(appt._id || appt.id) },
          {
            $set: {
              patientUserId: String(appt.patientId),
              doctorUserId: String(appt.doctorId),
              patientProfileId: pProf ? String(pProf._id || pProf.id) : appt.patientProfileId || '',
              doctorProfileId: dProf ? String(dProf._id || dProf.id) : appt.doctorProfileId || ''
            }
          }
        )
        .catch(() => {});
    }
    report.appointmentsLinked++;
  }

  return report;
};

if (require.main === module) {
  (async () => {
    const apply = process.argv.includes('--apply');
    config.validateEnv();
    await connectDB();
    const report = await runIdentityMigration({ dryRun: !apply });
    console.log('\n================ JIVEXA IDENTITY MIGRATION REPORT ================');
    console.log(JSON.stringify(report, null, 2));
    console.log('==================================================================\n');
    await disconnectDB();
    process.exit(0);
  })().catch((err) => {
    console.error('[Migration Error]:', err);
    process.exit(1);
  });
}

module.exports = { runIdentityMigration };
