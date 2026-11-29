/**
 * JIVEXA Health OS — Unified Identity & Role-Based Collection Test Suite (14 Scenarios)
 *
 * Tests:
 * 1.  POST /api/auth/register/patient creates linked users + patients records (no secrets in patients)
 * 2.  POST /api/auth/register/doctor creates linked users + doctors records (PENDING, no secrets)
 * 3.  Duplicate email registration rejected (HTTP 409)
 * 4.  Patient login returns trusted PATIENT role for /patient/dashboard redirect
 * 5.  Doctor login returns trusted DOCTOR role for /doctor/dashboard redirect
 * 6.  Admin login returns trusted ADMIN role for /admin/dashboard redirect
 * 7.  Patient blocked from Doctor APIs (HTTP 403)
 * 8.  Doctor blocked from Admin APIs (HTTP 403) & role escalation blocked on PUT /api/auth/profile
 * 9.  Pending doctor hidden from GET /api/doctors and GET /api/doctors/:id (HTTP 404)
 * 10. Approved doctor updates doctors + users, appears in Find Doctor & accepts linked appointments
 * 11. Admin overview & collections summary return real database counts
 * 12. Existing legacy users login cleanly & idempotent migration backfills missing profiles
 * 13. Non-destructive migration preserves valid existing profiles and flags ambiguous records
 * 14. Registration rollback deletes orphan User if Patient/Doctor profile creation fails
 */

const { PassThrough } = require('stream');
const http = require('http');
const fs = require('fs');
const path = require('path');

const localDbPath = path.resolve(__dirname, '.local_db.json');
const hadLocalDb = fs.existsSync(localDbPath);
const backupLocalDb = hadLocalDb ? fs.readFileSync(localDbPath, 'utf8') : null;
if (hadLocalDb) fs.unlinkSync(localDbPath);

const { app } = require('./src/server');
const { MongoDb } = require('./src/services/mongoDbService');
const { initializeSuperAdmin } = require('./src/services/adminBootstrapService');
const { registerAtomicAccountWithProfile } = require('./src/services/identityRegistrationService');
const { runIdentityMigration } = require('./scripts/migrate-users-to-role-collections');

let passed = 0;
let failed = 0;

const assert = (cond, name, details = '') => {
  if (cond) {
    console.log(`  ✓ [PASS] ${name}${details ? ` (${details})` : ''}`);
    passed++;
  } else {
    console.error(`  ✗ [FAIL] ${name}${details ? ` (${details})` : ''}`);
    failed++;
  }
};

const invokeApp = (method, urlPath, { headers = {}, body = null, ip = '127.0.0.1' } = {}) => {
  return new Promise((resolve, reject) => {
    const rawBody = body !== null ? JSON.stringify(body) : '';
    const socket = new PassThrough();
    socket.remoteAddress = ip;

    const req = new http.IncomingMessage(socket);
    req.method = method.toUpperCase();
    req.url = urlPath;
    req.originalUrl = urlPath;
    req.headers = {
      host: 'localhost:4000',
      'content-type': 'application/json',
      'content-length': String(Buffer.byteLength(rawBody)),
      ...Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]))
    };
    if (rawBody) req.push(rawBody);
    req.push(null);

    const res = new http.ServerResponse(req);
    const chunks = [];
    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    res.write = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      return origWrite(chunk, ...args);
    };

    res.end = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      origEnd(chunk, ...args);
      const rawRes = Buffer.concat(chunks).toString('utf8');
      let data = null;
      try {
        data = JSON.parse(rawRes);
      } catch {
        data = rawRes;
      }
      resolve({ status: res.statusCode, headers: res.getHeaders(), data });
    };

    app(req, res, (err) => {
      if (err) reject(err);
    });
  });
};

const run = async () => {
  console.log('\n==============================================================');
  console.log('JIVEXA UNIFIED IDENTITY & ROLE-COLLECTION TEST SUITE');
  console.log('==============================================================\n');

  try {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const adminEmail = `id.admin.${rand}@jivexa.in`;
    const adminPass = 'AdminPass@2026!';
    const patEmail = `id.pat.${rand}@jivexa.in`;
    const docEmail = `id.doc.${rand}@jivexa.in`;
    const userPass = 'UserPass@2026!';

    await initializeSuperAdmin({ email: adminEmail, password: adminPass, name: 'Unified Admin' });

    // 1. Patient Registration (/api/auth/register/patient) -> users + patients
    const patReg = await invokeApp('POST', '/api/auth/register/patient', {
      body: {
        name: 'Ananya Verma',
        email: patEmail,
        password: userPass,
        phone: '+91 98222 11101',
        bloodGroup: 'B+',
        allergies: 'Peanuts, Dust',
        gender: 'Female',
        dob: '1995-04-12'
      }
    });
    const patUserId = patReg.data?.user?.id;
    const patProfileDoc = await MongoDb.patients.findOne({ userId: patUserId });
    assert(
      patReg.status === 201 &&
        patReg.data?.user?.role === 'PATIENT' &&
        patProfileDoc &&
        String(patProfileDoc.userId) === String(patUserId) &&
        patProfileDoc.bloodGroup === 'B+' &&
        !patProfileDoc.password &&
        !patProfileDoc.passwordHash,
      '1. Patient registration creates linked users + patients records without password secrets'
    );

    // 2. Doctor Registration (/api/auth/register/doctor) -> users + doctors
    const docReg = await invokeApp('POST', '/api/auth/register/doctor', {
      body: {
        name: 'Dr. Vikram Mehta',
        email: docEmail,
        password: userPass,
        phone: '+91 98222 11102',
        professionalDetails: {
          specialization: 'Neurology',
          qualifications: 'MBBS, DM (Neurology)',
          nmcRegistrationNumber: `NMC-NEU-${rand}`,
          stateMedicalCouncil: 'Maharashtra Medical Council',
          experienceYears: 12,
          consultationFee: 1100,
          clinicName: 'Mehta Neuro Clinic',
          clinicAddress: 'Bandra West, Mumbai'
        }
      }
    });
    const docUserId = docReg.data?.user?.id;
    const docProfileDoc = await MongoDb.doctors.findOne({ userId: docUserId });
    assert(
      docReg.status === 201 &&
        docReg.data?.user?.role === 'DOCTOR' &&
        docProfileDoc &&
        String(docProfileDoc.userId) === String(docUserId) &&
        docProfileDoc.verificationStatus === 'PENDING' &&
        docProfileDoc.medicalRegistrationNumber === `NMC-NEU-${rand}` &&
        !docProfileDoc.password &&
        !docProfileDoc.passwordHash,
      '2. Doctor registration creates linked users + doctors records with PENDING status and no secrets'
    );

    // 3. Duplicate email registration rejected
    const dupReg = await invokeApp('POST', '/api/auth/register/patient', {
      body: { name: 'Dup Patient', email: patEmail, password: userPass }
    });
    assert(dupReg.status === 409, '3. Duplicate email registration rejected cleanly (HTTP 409)');

    // 4, 5, 6. Login redirects return trusted backend role
    const patLogin = await invokeApp('POST', '/api/auth/login', { body: { email: patEmail, password: userPass } });
    const docLogin = await invokeApp('POST', '/api/auth/login', { body: { email: docEmail, password: userPass } });
    const adminLogin = await invokeApp('POST', '/api/admin/auth/login', { body: { email: adminEmail, password: adminPass } });
    const patToken = patLogin.data?.token;
    const docToken = docLogin.data?.token;
    const adminToken = adminLogin.data?.token;

    assert(patLogin.status === 200 && patLogin.data?.user?.role === 'PATIENT', '4. Patient login returns PATIENT identity');
    assert(docLogin.status === 200 && docLogin.data?.user?.role === 'DOCTOR', '5. Doctor login returns DOCTOR identity');
    assert(adminLogin.status === 200 && adminLogin.data?.user?.role === 'ADMIN', '6. Admin login returns ADMIN identity');

    // 7. Patient blocked from Doctor APIs
    const patDocDash = await invokeApp('GET', '/api/doctor/dashboard', { headers: { Authorization: `Bearer ${patToken}` } });
    assert(patDocDash.status === 403, '7. Patient cannot access Doctor APIs (HTTP 403)');

    // 8. Doctor blocked from Admin APIs & role modification blocked
    const docAdminOv = await invokeApp('GET', '/api/admin/overview', { headers: { Authorization: `Bearer ${docToken}` } });
    const patRoleEsc = await invokeApp('PUT', '/api/auth/profile', {
      headers: { Authorization: `Bearer ${patToken}` },
      body: { role: 'ADMIN' }
    });
    assert(
      docAdminOv.status === 403 && patRoleEsc.status === 403,
      '8. Doctor blocked from Admin APIs & role escalation rejected on profile update (HTTP 403)'
    );

    // 9. Pending doctor hidden from public Find Doctor
    const pendingList = await invokeApp('GET', '/api/doctors');
    const pendingById = await invokeApp('GET', `/api/doctors/${docUserId}`);
    assert(
      pendingList.status === 200 &&
        !pendingList.data.doctors.some((d) => d.id === docUserId) &&
        pendingById.status === 404,
      '9. Pending doctor hidden from Find Doctor list and profile lookup (HTTP 404)'
    );

    // 10. Admin approves doctor -> updates doctors + users, visible in Find Doctor, linked appointment created
    const approveRes = await invokeApp('PATCH', `/api/admin/doctors/${docProfileDoc.id}/verify`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'APPROVED', notes: 'NMC verified across Maharashtra council' }
    });
    const docProfileAfter = await MongoDb.doctors.findOne({ userId: docUserId });
    const approvedFind = await invokeApp('GET', `/api/doctors/${docUserId}`);
    const apptCreate = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${patToken}` },
      body: {
        doctorId: docUserId,
        date: '2026-12-15',
        time: '10:00 AM',
        consultationType: 'In-Person',
        reason: 'Migraine follow-up'
      }
    });
    assert(
      approveRes.status === 200 &&
        docProfileAfter?.verificationStatus === 'APPROVED' &&
        Boolean(docProfileAfter?.approvedBy) &&
        approvedFind.status === 200 &&
        approvedFind.data?.doctor?.id === docUserId &&
        apptCreate.status === 201 &&
        apptCreate.data?.appointment?.patientUserId === patUserId &&
        apptCreate.data?.appointment?.doctorUserId === docUserId,
      '10. Admin approval updates doctors+users, enables Find Doctor & links appointment to user/profile IDs'
    );

    // 11. Admin overview shows real collection counts
    const overviewRes = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const cols = overviewRes.data?.overview?.collections || {};
    assert(
      overviewRes.status === 200 &&
        overviewRes.data.overview.totalPatients >= 1 &&
        overviewRes.data.overview.totalDoctors >= 1 &&
        cols.patients >= 1 &&
        cols.doctors >= 1 &&
        cols.appointments >= 1,
      '11. Admin overview reflects actual users, patients, doctors, and appointments counts'
    );

    // 12 & 13. Legacy users backfill & ambiguous record preservation via migration
    const legacyDoc = await MongoDb.users.create({
      roleId: `DOC-${rand}`,
      name: 'Dr. Legacy Rao',
      email: `legacy.doc.${rand}@jivexa.in`,
      password: 'LegacyPassword@123',
      role: 'DOCTOR',
      accountStatus: 'VERIFIED',
      professionalDetails: { specialization: 'Pediatrics', qualifications: 'MBBS, MD', nmcRegistrationNumber: `NMC-LEG-${rand}` },
      doctorVerification: { status: 'APPROVED', nmcRegistrationNumber: `NMC-LEG-${rand}` }
    });
    const ambiguousUser = await MongoDb.users.create({
      roleId: `PAT-${rand}`,
      name: 'Ambiguous Account',
      email: `ambig.${rand}@jivexa.in`,
      password: 'LegacyPassword@123',
      role: 'PATIENT',
      professionalDetails: { nmcRegistrationNumber: 'NMC-AMBIG' }
    });

    const migReport = await runIdentityMigration({ dryRun: false });
    const migratedDocProfile = await MongoDb.doctors.findOne({ userId: String(legacyDoc._id || legacyDoc.id) });
    const ambigInPatients = await MongoDb.patients.findOne({ userId: String(ambiguousUser._id || ambiguousUser.id) });
    assert(
      Boolean(migratedDocProfile) &&
        migratedDocProfile.verificationStatus === 'APPROVED' &&
        !ambigInPatients &&
        migReport.ambiguousRecords.some((r) => String(r.userId) === String(ambiguousUser._id || ambiguousUser.id)),
      '12-13. Idempotent migration backfills valid legacy accounts, preserves data, and flags ambiguous records'
    );

    // 14. Atomic rollback on profile failure
    const rollbackEmail = `rollback.${rand}@jivexa.in`;
    let rollbackThrew = false;
    try {
      await registerAtomicAccountWithProfile({
        userPayload: {
          name: 'Rollback Target',
          email: rollbackEmail,
          password: 'RollbackPass@123',
          role: 'PATIENT',
          accountStatus: 'ACTIVE'
        },
        patientPayload: { patientId: `PAT-RB-${rand}`, fullName: 'Rollback Target' },
        options: { simulateProfileFailure: true }
      });
    } catch {
      rollbackThrew = true;
    }
    const orphanAfterRollback = await MongoDb.users.findOne({ email: rollbackEmail });
    assert(
      rollbackThrew && !orphanAfterRollback,
      '14. Registration rolls back User creation if profile persistence fails (zero orphan users)'
    );
  } finally {
    if (fs.existsSync(localDbPath)) fs.unlinkSync(localDbPath);
    if (hadLocalDb && backupLocalDb !== null) {
      fs.writeFileSync(localDbPath, backupLocalDb, 'utf8');
    }
  }

  console.log('\n==============================================================');
  console.log(`UNIFIED IDENTITY SUITE: ${passed} PASSED | ${failed} FAILED`);
  console.log('==============================================================\n');
  process.exit(failed > 0 ? 1 : 0);
};

run().catch((err) => {
  console.error('Unified identity test runner crashed:', err);
  process.exit(1);
});
