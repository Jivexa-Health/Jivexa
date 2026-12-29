/**
 * JIVEXA Centralized Admin Panel — Comprehensive Security & Integration Test Suite
 * Covers:
 * - No public Admin registration (403)
 * - Super Admin initialization & bcrypt password hashing
 * - Dedicated Admin login (valid, invalid, rate-limiting, suspended rejection)
 * - Strict RBAC: Unauthenticated (401), Patient (403), Doctor (403) blocked from Admin APIs
 * - Granular Admin sub-roles (VERIFICATION_ADMIN vs SUPER_ADMIN)
 * - Doctor verification lifecycle (PENDING -> INFO_REQUESTED -> APPROVED -> visible in Find Doctor, REJECTED -> hidden)
 * - Patient management & suspension enforcement
 * - Appointment management, Health Records metadata-only oversight, AI Monitoring (no key leaks)
 * - Support tickets, Notifications, Analytics, Security logs, System Settings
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
const { initializeSuperAdmin } = require('./src/services/adminBootstrapService');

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
      } catch (e) {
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
  console.log('JIVEXA CENTRALIZED ADMIN PANEL — SECURITY & WORKFLOW TEST SUITE');
  console.log('==============================================================\n');

  try {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const superAdminEmail = `super.admin.${rand}@jivexa.in`;
    const superAdminPass = 'SuperAdmin@2026!';
    const verifAdminEmail = `verif.admin.${rand}@jivexa.in`;
    const verifAdminPass = 'VerifAdmin@2026!';
    const patEmail = `pat.adm.${rand}@jivexa.in`;
    const docEmail = `doc.adm.${rand}@jivexa.in`;
    const docRejectedEmail = `doc.rej.${rand}@jivexa.in`;
    const userPass = 'UserPass@2026!';

    // 1. Public ADMIN registration must fail
    const pubAdminReg = await invokeApp('POST', '/api/auth/signup', {
      body: { name: 'Hacker Admin', email: `hacker.${rand}@jivexa.in`, password: userPass, role: 'ADMIN' }
    });
    assert(pubAdminReg.status === 403, 'Public ADMIN signup is blocked (HTTP 403)');

    // 2. Initialize Super Admin & test invalid + valid + rate-limited login
    const bootRes = await initializeSuperAdmin({
      email: superAdminEmail,
      password: superAdminPass,
      name: 'JIVEXA Root Super Admin'
    });
    assert(bootRes.initialized && bootRes.action === 'created', 'Super Admin initialized via bootstrap service');

    const badPassRes = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: superAdminEmail, password: 'WrongPassword1!' },
      ip: '10.10.10.1'
    });
    assert(badPassRes.status === 401, 'Invalid Admin credentials rejected (HTTP 401)');

    // Trigger rate limiting from separate IP after 8 failures on nonexistent email
    let rateLimitedStatus = 0;
    for (let i = 0; i < 9; i++) {
      const r = await invokeApp('POST', '/api/admin/auth/login', {
        body: { email: `brute.${rand}@jivexa.in`, password: 'WrongPassword1!' },
        ip: '10.10.10.99'
      });
      rateLimitedStatus = r.status;
    }
    assert(rateLimitedStatus === 429, 'Admin login rate limiter blocks brute force attempts (HTTP 429)');

    const adminLoginRes = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: superAdminEmail, password: superAdminPass },
      ip: '10.10.10.2'
    });
    assert(
      adminLoginRes.status === 200 &&
        adminLoginRes.data?.token &&
        adminLoginRes.data?.user?.adminRole === 'SUPER_ADMIN',
      'Super Admin logs in successfully via /api/admin/auth/login'
    );
    const superToken = adminLoginRes.data.token;

    // 3. Register Patient MVP & Doctors (must still work seamlessly)
    const patReg = await invokeApp('POST', '/api/auth/signup', {
      body: { name: 'Riya Patient', email: patEmail, password: userPass, phone: '+91 98111 00001', role: 'PATIENT' }
    });
    assert(patReg.status === 201 && patReg.data?.user?.role === 'PATIENT', 'Existing Patient MVP signup preserved');
    const patToken = patReg.data.token;
    const patId = patReg.data.user.id;

    // Patient login fails on Admin portal
    const patAdminLogin = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: patEmail, password: userPass },
      ip: '10.10.10.3'
    });
    assert(patAdminLogin.status === 401, 'Patient account rejected on /api/admin/auth/login');

    const docReg = await invokeApp('POST', '/api/auth/signup', {
      body: {
        name: 'Dr. Kavita Iyer',
        email: docEmail,
        password: userPass,
        phone: '+91 98111 00002',
        role: 'DOCTOR',
        professionalDetails: {
          specialization: 'Cardiology',
          qualifications: 'MBBS, DM (Cardiology)',
          experienceYears: 11,
          clinicName: 'Iyer Heart Center',
          clinicAddress: 'MG Road',
          city: 'Bengaluru',
          consultationFee: 900,
          nmcRegistrationNumber: `NMC-CARD-${rand}`,
          stateMedicalCouncil: 'Karnataka Medical Council'
        }
      }
    });
    assert(docReg.status === 201, 'Doctor 1 registered with PENDING verification');
    const docToken = docReg.data.token;
    const docId = docReg.data.user.id;

    const doc2Reg = await invokeApp('POST', '/api/auth/signup', {
      body: {
        name: 'Dr. Fake Doc',
        email: docRejectedEmail,
        password: userPass,
        phone: '+91 98111 00003',
        role: 'DOCTOR',
        professionalDetails: {
          specialization: 'Dermatology',
          qualifications: 'MBBS',
          experienceYears: 2,
          clinicName: 'Skin Care Clinic',
          clinicAddress: 'Sector 18',
          city: 'Noida',
          consultationFee: 500,
          nmcRegistrationNumber: `NMC-FAKE-${rand}`
        }
      }
    });
    const doc2Id = doc2Reg.data.user.id;

    // 4. Unauthenticated, Patient, and Doctor blocked from Admin APIs
    const unauthOverview = await invokeApp('GET', '/api/admin/overview');
    assert(unauthOverview.status === 401, 'Unauthenticated request to /api/admin/overview blocked (HTTP 401)');

    const patOverview = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${patToken}` }
    });
    assert(patOverview.status === 403, 'Patient blocked from Admin overview API (HTTP 403)');

    const docOverview = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${docToken}` }
    });
    assert(docOverview.status === 403, 'Doctor blocked from Admin overview API (HTTP 403)');

    // 5. Super Admin creates Verification Admin & verifies RBAC boundaries
    const createVerif = await invokeApp('POST', '/api/admin/roles/admins', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: {
        name: 'Verif Officer',
        email: verifAdminEmail,
        password: verifAdminPass,
        adminRole: 'VERIFICATION_ADMIN'
      }
    });
    assert(createVerif.status === 201 && createVerif.data?.admin?.adminRole === 'VERIFICATION_ADMIN', 'Super Admin provisions VERIFICATION_ADMIN');

    const verifLogin = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: verifAdminEmail, password: verifAdminPass },
      ip: '10.10.10.4'
    });
    const verifToken = verifLogin.data.token;
    assert(verifLogin.status === 200, 'VERIFICATION_ADMIN logs in via Admin portal');

    // Verification Admin CANNOT access AI monitoring, settings, or create admins
    const verifAiBlocked = await invokeApp('GET', '/api/admin/ai-monitoring', {
      headers: { Authorization: `Bearer ${verifToken}` }
    });
    assert(verifAiBlocked.status === 403, 'VERIFICATION_ADMIN blocked from AI monitoring endpoint (HTTP 403)');

    const verifCreateAdminBlocked = await invokeApp('POST', '/api/admin/roles/admins', {
      headers: { Authorization: `Bearer ${verifToken}` },
      body: { name: 'Rogue', email: `rogue.${rand}@jivexa.in`, password: userPass, adminRole: 'SUPER_ADMIN' }
    });
    assert(verifCreateAdminBlocked.status === 403, 'Non-Super Admin blocked from creating Admin accounts (HTTP 403)');

    // 6. Doctor Verification Workflow (INFO_REQUESTED -> APPROVED vs REJECTED)
    const reqInfoRes = await invokeApp('PATCH', `/api/admin/doctors/${docId}/verify`, {
      headers: { Authorization: `Bearer ${verifToken}` },
      body: { status: 'INFO_REQUESTED', notes: 'Please verify KMC certificate number.' }
    });
    assert(
      reqInfoRes.status === 200 &&
        reqInfoRes.data?.doctor?.doctorVerification?.status === 'INFO_REQUESTED',
      'VERIFICATION_ADMIN requests additional info with audit trail'
    );

    const approveDocRes = await invokeApp('PATCH', `/api/admin/doctors/${docId}/verify`, {
      headers: { Authorization: `Bearer ${verifToken}` },
      body: { status: 'APPROVED', notes: 'KMC verified' }
    });
    assert(approveDocRes.status === 200 && approveDocRes.data?.doctor?.verificationStatus === 'APPROVED', 'Doctor 1 approved');

    const rejectDoc2Res = await invokeApp('PATCH', `/api/admin/doctors/${doc2Id}/verify`, {
      headers: { Authorization: `Bearer ${verifToken}` },
      body: { status: 'REJECTED', notes: 'Invalid NMC registration' }
    });
    assert(rejectDoc2Res.status === 200 && rejectDoc2Res.data?.doctor?.verificationStatus === 'REJECTED', 'Doctor 2 rejected');

    // Check Find Doctor public endpoint
    const findDocs = await invokeApp('GET', '/api/doctors');
    assert(
      findDocs.status === 200 &&
        findDocs.data.doctors.some((d) => d.id === docId) &&
        !findDocs.data.doctors.some((d) => d.id === doc2Id),
      'Approved doctor visible in Find Doctor; rejected doctor hidden'
    );

    // 7. Book Appointment & Save Report + Health Records Privacy Oversight
    const repSave = await invokeApp('POST', '/api/ai/reports', {
      headers: { Authorization: `Bearer ${patToken}` },
      body: {
        id: `rep_priv_${rand}`,
        fileName: 'Secret_Blood_Work.pdf',
        reportTitle: 'Private Blood Panel',
        healthScore: 76,
        summary: 'CONFIDENTIAL_RAW_LAB_TEXT_SHOULD_NOT_LEAK_TO_ADMIN'
      }
    });
    assert(repSave.status === 201, 'Patient saves medical report to vault');
    const repId = repSave.data.report.id || repSave.data.report._id;

    const getNextWeekdayIso = (offsetDays) => {
      const d = new Date(Date.now() + offsetDays * 86400000);
      while (d.getDay() === 0 || d.getDay() === 6) {
        d.setDate(d.getDate() + 1);
      }
      return d.toISOString().split('T')[0];
    };
    const futureDate = getNextWeekdayIso(7);
    const futureReschedDate = getNextWeekdayIso(10);
    const apptBook = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${patToken}` },
      body: {
        doctorId: docId,
        date: futureDate,
        time: '10:00 AM',
        consultationType: 'In-Person',
        reason: 'Cardiology consultation',
        sharedReportIds: [repId]
      }
    });
    assert(apptBook.status === 201, 'Patient books appointment with approved doctor');
    const bookedApptId = apptBook.data.appointment.id || apptBook.data.appointment._id;

    const adminAppts = await invokeApp('GET', '/api/admin/appointments', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert(adminAppts.status === 200 && adminAppts.data.count >= 1, 'Admin views platform appointments');

    // Reschedule appointment with schedule slot validation
    const badResched = await invokeApp('PATCH', `/api/admin/appointments/${bookedApptId}/status`, {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { status: 'Confirmed', date: futureDate, time: '03:00 AM', note: 'Invalid off-hours' }
    });
    assert(badResched.status === 400, 'Admin appointment reschedule rejects off-schedule time slot (HTTP 400)');

    const goodResched = await invokeApp('PATCH', `/api/admin/appointments/${bookedApptId}/status`, {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { status: 'Confirmed', date: futureReschedDate, time: '11:30 AM', note: 'Moved by clinic desk' }
    });
    assert(
      goodResched.status === 200 &&
        goodResched.data.appointment?.date === futureReschedDate &&
        goodResched.data.appointment?.time === '11:30 AM',
      'Admin appointment reschedule validates slot and updates date/time'
    );

    // Health Records Oversight must NOT leak raw summary or parameters
    const oversightRes = await invokeApp('GET', '/api/admin/health-records-oversight', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    const oversightRaw = JSON.stringify(oversightRes.data || {});
    assert(
      oversightRes.status === 200 &&
        oversightRes.data.oversight.activeConsentedSharesCount >= 1 &&
        !oversightRaw.includes('CONFIDENTIAL_RAW_LAB_TEXT_SHOULD_NOT_LEAK_TO_ADMIN'),
      'Health records oversight exposes consent metadata only (no raw clinical report data)'
    );

    // 8. Patient Management & Account Suspension Enforcement
    const patListRes = await invokeApp('GET', '/api/admin/patients?search=Riya', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert(patListRes.status === 200 && patListRes.data.patients.length === 1, 'Admin searches patients list');

    const suspendPat = await invokeApp('PATCH', `/api/admin/patients/${patId}/status`, {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { status: 'SUSPENDED', reason: 'Test suspension' }
    });
    assert(suspendPat.status === 200 && suspendPat.data.patient.status === 'Suspended', 'Admin suspends patient account');

    const suspendedAccess = await invokeApp('GET', '/api/appointments', {
      headers: { Authorization: `Bearer ${patToken}` }
    });
    assert(suspendedAccess.status === 403, 'Suspended patient blocked from protected routes (HTTP 403)');

    const reactivatePat = await invokeApp('PATCH', `/api/admin/patients/${patId}/status`, {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { status: 'ACTIVE', reason: 'Restored after test' }
    });
    assert(reactivatePat.status === 200 && reactivatePat.data.patient.status === 'Active', 'Admin reactivates patient account');

    // 9. Support Tickets, Notifications, AI Monitoring, Analytics, Security Logs, Settings
    const tktCreate = await invokeApp('POST', '/api/support/tickets', {
      headers: { Authorization: `Bearer ${patToken}` },
      body: { category: 'Appointment', subject: 'Need invoice copy', description: 'Please send receipt', priority: 'HIGH' }
    });
    assert(tktCreate.status === 201, 'Patient submits support ticket');
    const tktId = tktCreate.data.ticket.id || tktCreate.data.ticket._id;

    const tktRespond = await invokeApp('PATCH', `/api/admin/support/tickets/${tktId}`, {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { status: 'RESOLVED', adminResponse: 'Receipt emailed to registered address.' }
    });
    assert(tktRespond.status === 200 && tktRespond.data.ticket.status === 'RESOLVED', 'Admin resolves support ticket with response');

    const notifCreate = await invokeApp('POST', '/api/admin/notifications', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { title: 'Scheduled Upgrade', message: 'Database index maintenance at 02:00 IST.', type: 'MAINTENANCE', targetAudience: 'ALL' }
    });
    assert(notifCreate.status === 201, 'Admin broadcasts maintenance notification');

    const aiMonRes = await invokeApp('GET', '/api/admin/ai-monitoring', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    const aiMonRaw = JSON.stringify(aiMonRes.data || {});
    const svcStatus = aiMonRes.data?.monitoring?.serviceStatus || {};
    assert(
      aiMonRes.status === 200 &&
        svcStatus.primaryModel === 'gemini-2.5-flash' &&
        ['OPERATIONAL', 'DEGRADED', 'UNAVAILABLE'].includes(svcStatus.geminiApiStatus) &&
        ['OPERATIONAL', 'DEGRADED', 'UNAVAILABLE'].includes(svcStatus.aiChatbotStatus) &&
        ['OPERATIONAL', 'DEGRADED', 'UNAVAILABLE'].includes(svcStatus.aiReportAnalyzerStatus) &&
        ['CONNECTED', 'DISCONNECTED'].includes(svcStatus.databaseStatus) &&
        typeof svcStatus.resilientModeActive === 'boolean' &&
        !aiMonRaw.includes('AIza'),
      'AI monitoring returns model/telemetry status and service flags without leaking API keys'
    );

    // 10. Security Hardening: NoSQL operator injection neutralization + Security headers
    const nosqlProbe = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: { $gt: '' }, password: { $ne: '' } },
      ip: '10.0.0.88'
    });
    assert(
      (nosqlProbe.status === 400 || nosqlProbe.status === 401) &&
        !nosqlProbe.data?.token &&
        nosqlProbe.headers['x-frame-options'] === 'DENY' &&
        nosqlProbe.headers['x-content-type-options'] === 'nosniff',
      'Security middleware blocks NoSQL operator objects on login and sets security headers'
    );

    const analyticsRes = await invokeApp('GET', '/api/admin/analytics', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert(analyticsRes.status === 200 && analyticsRes.data.analytics?.summary?.totalUsers >= 4, 'Admin analytics endpoint aggregates real database records');

    const secLogsRes = await invokeApp('GET', '/api/admin/security-logs?category=FAILED_LOGINS', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert(secLogsRes.status === 200 && secLogsRes.data.logs.length >= 1, 'Security logs capture failed admin logins');

    const settingsUpdate = await invokeApp('PATCH', '/api/admin/settings', {
      headers: { Authorization: `Bearer ${superToken}` },
      body: { maintenanceMode: false, requireNmcVerification: true }
    });
    assert(settingsUpdate.status === 200 && settingsUpdate.data.settings.requireNmcVerification === true, 'Super Admin updates operational settings');

    // 11. GeoJSON Schema Safety (Doctor without coords must NOT produce invalid { type: 'Point' })
    const User = require('./src/models/User');
    const docSchemaCheck = new User({
      name: 'Geo Test Doctor',
      email: `geo.${rand}@jivexa.in`,
      password: 'HashPassword@123',
      role: 'DOCTOR',
      professionalDetails: {
        specialization: 'General Physician',
        qualifications: 'MBBS',
        nmcRegistrationNumber: `NMC-GEO-${rand}`,
        clinicName: 'Clinic'
      }
    });
    assert(
      docSchemaCheck.toObject().professionalDetails?.location === undefined,
      'User schema omits empty professionalDetails.location when coordinates are not provided'
    );

    // 12. Admin Overview Accurate DB Counts & Backend Health Fields
    const overviewRes = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    const ov = overviewRes.data?.overview || {};
    assert(
      overviewRes.status === 200 &&
        ov.totalPatients >= 1 &&
        ov.totalDoctors >= 2 &&
        ov.approvedDoctors >= 1 &&
        ov.rejectedDoctors >= 1 &&
        ov.totalAppointments >= 1 &&
        typeof ov.backendHealth?.dbConnected === 'boolean' &&
        Boolean(ov.backendHealth?.databaseName),
      'Admin overview returns accurate non-zero database counts and explicit backend/DB health fields'
    );

    // 13. Isolated Admin Cookie & /api/admin/auth/me + Logout Session Revocation
    const meWithCookieConflict = await invokeApp('GET', '/api/admin/auth/me', {
      headers: { Cookie: `token=${patToken}; admin_token=${superToken}` }
    });
    assert(
      meWithCookieConflict.status === 200 && meWithCookieConflict.data?.user?.role === 'ADMIN',
      'Admin /auth/me prioritizes isolated admin_token cookie over patient/doctor token cookie'
    );

    const patBlockedMe = await invokeApp('GET', '/api/admin/auth/me', {
      headers: { Authorization: `Bearer ${patToken}` }
    });
    assert(patBlockedMe.status === 403, 'Non-admin user blocked from /api/admin/auth/me (HTTP 403)');

    const adminLogoutRes = await invokeApp('POST', '/api/admin/auth/logout', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert(adminLogoutRes.status === 200 && adminLogoutRes.data?.success === true, 'Admin logout revokes session cleanly');

    const postLogoutOverview = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${superToken}` }
    });
    assert(postLogoutOverview.status === 401, 'Revoked admin session token rejected after logout (HTTP 401)');

    // 14. Additional Admin Endpoints (/dashboard/stats, /health, /doctors/pending, /approve, /reject, /reports, /auth/setup)
    const freshVerifRes = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: superAdminEmail, password: superAdminPass },
      ip: '10.10.10.22'
    });
    const freshAdminToken = freshVerifRes.data?.token;

    const dashStatsRes = await invokeApp('GET', '/api/admin/dashboard/stats', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(
      dashStatsRes.status === 200 &&
        dashStatsRes.data?.stats?.totalUsers >= 4 &&
        dashStatsRes.data?.stats?.totalMedicalReports >= 1,
      'GET /api/admin/dashboard/stats returns full real metrics'
    );

    const dbHealthRes = await invokeApp('GET', '/api/admin/health', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(
      dbHealthRes.status === 200 &&
        dbHealthRes.data?.health?.status === 'DISCONNECTED' &&
        dbHealthRes.data?.health?.storageStats?.status === 'Unavailable',
      'GET /api/admin/health never reports fake healthy status or invented storage when disconnected'
    );

    const doc3Reg = await invokeApp('POST', '/api/auth/register/doctor', {
      body: {
        name: 'Dr. Pending Review',
        email: `pending.doc.${rand}@jivexa.in`,
        password: userPass,
        phone: '+91 98111 00099',
        professionalDetails: {
          specialization: 'Orthopedics',
          qualifications: 'MBBS, MS',
          nmcRegistrationNumber: `NMC-PEN-${rand}`,
          clinicName: 'Ortho Care',
          clinicAddress: 'Indiranagar, Bengaluru'
        }
      }
    });
    const doc3Id = doc3Reg.data?.user?.id;

    const pendingQueueRes = await invokeApp('GET', '/api/admin/doctors/pending', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(
      pendingQueueRes.status === 200 && pendingQueueRes.data?.doctors?.some((d) => d.id === doc3Id),
      'GET /api/admin/doctors/pending returns pending doctor application'
    );

    const rejectNoReason = await invokeApp('PATCH', `/api/admin/doctors/${doc3Id}/reject`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` },
      body: {}
    });
    assert(rejectNoReason.status === 400, 'PATCH /api/admin/doctors/:id/reject requires rejection reason (HTTP 400)');

    const approveDoc3 = await invokeApp('PATCH', `/api/admin/doctors/${doc3Id}/approve`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` },
      body: { notes: 'Verified credentials via KMC portal' }
    });
    assert(approveDoc3.status === 200 && approveDoc3.data?.doctor?.verificationStatus === 'APPROVED', 'PATCH /api/admin/doctors/:id/approve updates doctor to APPROVED');

    const reportsMetaRes = await invokeApp('GET', '/api/admin/reports', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const reportsMetaRaw = JSON.stringify(reportsMetaRes.data || {});
    assert(
      reportsMetaRes.status === 200 &&
        reportsMetaRes.data?.reports?.length >= 1 &&
        !reportsMetaRaw.includes('CONFIDENTIAL_RAW_LAB_TEXT_SHOULD_NOT_LEAK_TO_ADMIN'),
      'GET /api/admin/reports returns report metadata only without leaking private summaries'
    );

    const setupClosedRes = await invokeApp('POST', '/api/admin/auth/setup', {
      headers: { 'x-admin-setup-key': 'any-key' },
      body: { email: `rogue.admin.${rand}@jivexa.in`, password: 'RoguePassword@123' }
    });
    assert(setupClosedRes.status === 403, 'POST /api/admin/auth/setup stays closed when Admin already exists (HTTP 403)');

    // 15. Database Reset Safety Guard Verification (never runs destructive reset without match + backup)
    const { verifyBackupFile, executeConfirmedReset } = require('./scripts/backup-and-reset-db');
    let abortedSafely = false;
    try {
      await executeConfirmedReset({ confirmDb: 'wrong_db', backupFilePath: '/nonexistent.json' });
    } catch {
      abortedSafely = true;
    }
    const badBackupCheck = verifyBackupFile('/nonexistent.json', 'test');
    assert(abortedSafely && !badBackupCheck.valid, 'Database reset strictly aborts unless target DB confirmation and verified backup match');

    // 16. Selective Patient & Doctor Clean Reset Safety & Relationship Verification
    const {
      buildSelectiveCleanupPlan,
      verifySelectiveBackupFile,
      executeSelectiveCleanReset
    } = require('./scripts/clean-reset-patients-doctors');

    let selectiveAborted = false;
    try {
      await executeSelectiveCleanReset({ confirmDb: 'wrong_db', backupFilePath: '/nonexistent.json' });
    } catch {
      selectiveAborted = true;
    }
    assert(selectiveAborted, 'Selective clean reset aborts cleanly on wrong confirmation or missing backup');

    const mockCollectionsData = {
      users: [
        { _id: 'adm_1', role: 'ADMIN', email: 'super@jivexa.in' },
        { _id: 'phr_1', role: 'PHARMACY', email: 'pharm@jivexa.in' },
        { _id: 'amb_1', role: 'AMBULANCE_PARTNER', email: 'amb@jivexa.in' },
        { _id: 'pat_u1', role: 'PATIENT', roleId: 'PAT-1', healthId: 'HID-1', email: 'p1@test.in' },
        { _id: 'doc_u1', role: 'DOCTOR', roleId: 'DOC-1', email: 'd1@test.in' }
      ],
      patients: [{ _id: 'pat_p1', userId: 'pat_u1', patientId: 'PAT-1', healthId: 'HID-1' }],
      doctors: [{ _id: 'doc_p1', userId: 'doc_u1', doctorId: 'DOC-1' }],
      appointments: [{ _id: 'apt_1', patientId: 'pat_u1', doctorId: 'doc_u1' }],
      healthids: [
        { _id: 'hid_pat', userId: 'pat_u1', healthId: 'HID-1' },
        { _id: 'hid_orp', userId: 'deleted_pat_99', healthId: 'HID-99' },
        { _id: 'hid_adm', userId: 'adm_1', healthId: 'HID-ADM' }
      ],
      medicalreports: [
        { _id: 'rep_1', patientId: 'pat_u1' },
        { _id: 'rep_spoof', patientId: 'attacker_pat_123' }
      ],
      prescriptions: [{ _id: 'rx_1', patientId: 'pat_u1', doctorId: 'doc_u1' }],
      conversations: [
        { _id: 'conv_pat', userId: 'pat_u1' },
        { _id: 'conv_adm', userId: 'adm_1' }
      ],
      aidailyusages: [
        { _id: 'ai_pat', userId: 'pat_u1', dateKey: '2026-11-29' },
        { _id: 'ai_adm', userId: 'adm_1', dateKey: '2026-11-29' }
      ],
      sessions: [
        { _id: 'sess_pat', userId: 'pat_u1' },
        { _id: 'sess_adm', userId: 'adm_1' }
      ],
      supporttickets: [
        { _id: 'tkt_pat', userId: 'pat_u1', userRole: 'PATIENT' },
        { _id: 'tkt_adm', userId: 'adm_1', userRole: 'ADMIN' }
      ],
      platformnotifications: [
        { _id: 'notif_sys', targetAudience: 'ALL', targetUserId: '' },
        { _id: 'notif_usr', targetAudience: 'USER', targetUserId: 'pat_u1' }
      ],
      auditlogs: [
        { _id: 'aud_adm', actorId: 'adm_1', actorRole: 'ADMIN' },
        { _id: 'aud_unk', actorId: 'bad@example.com', actorRole: 'UNKNOWN' },
        { _id: 'aud_pat', actorId: 'pat_u1', actorRole: 'PATIENT' }
      ],
      systemsettings: [{ _id: 'global_platform_settings', maintenanceMode: false }]
    };

    const matchesFilter = (doc, filter) => {
      if (!filter) return false;
      if (filter.$and) return filter.$and.every((sub) => matchesFilter(doc, sub));
      if (filter.$or) return filter.$or.some((sub) => matchesFilter(doc, sub));
      return Object.entries(filter).every(([k, cond]) => {
        const val = doc[k];
        if (cond && typeof cond === 'object' && !Array.isArray(cond)) {
          if ('$in' in cond) return cond.$in.includes(val);
          if ('$nin' in cond) return !cond.$nin.includes(val);
          if ('$ne' in cond) return val !== cond.$ne;
        }
        return val === cond;
      });
    };

    const mockDb = {
      collection: (name) => ({
        find: () => ({ toArray: async () => mockCollectionsData[name] || [] }),
        countDocuments: async (filter) => {
          const rows = mockCollectionsData[name] || [];
          if (!filter) return rows.length;
          return rows.filter((r) => matchesFilter(r, filter)).length;
        }
      })
    };

    const mockPlan = await buildSelectiveCleanupPlan(mockDb, Object.keys(mockCollectionsData));
    const planMap = Object.fromEntries(mockPlan.collectionPlans.map((c) => [c.collection, c]));
    assert(
      planMap.users.proposedDeleteCount === 2 &&
        planMap.users.proposedPreserveCount === 3 &&
        planMap.patients.proposedDeleteCount === 1 &&
        planMap.doctors.proposedDeleteCount === 1 &&
        planMap.healthids.proposedDeleteCount === 2 &&
        planMap.healthids.proposedPreserveCount === 1 &&
        planMap.medicalreports.proposedDeleteCount === 2 &&
        planMap.sessions.proposedDeleteCount === 1 &&
        planMap.sessions.proposedPreserveCount === 1 &&
        planMap.platformnotifications.proposedDeleteCount === 1 &&
        planMap.platformnotifications.proposedPreserveCount === 1 &&
        planMap.auditlogs.proposedDeleteCount === 1 &&
        planMap.auditlogs.proposedPreserveCount === 2 &&
        planMap.systemsettings.proposedDeleteCount === 0 &&
        planMap.systemsettings.proposedPreserveCount === 1,
      'Selective clean-reset plan deletes active & orphaned Patient/Doctor/test records while preserving Admin, Pharmacy, Ambulance, SystemSettings, system announcements & Admin security logs'
    );
    assert(
      verifySelectiveBackupFile('/nonexistent.json', 'test').valid === false,
      'Selective backup verifier rejects missing/unreadable backups'
    );

    // 17. Admin Panel Permanent Delete User Feature (Patient & Doctor + Protections + Preserved Records)
    const { MongoDb } = require('./src/services/mongoDbService');
    const delPatEmail = `del.pat.${rand}@jivexa.in`;
    const delDocEmail = `del.doc.${rand}@jivexa.in`;

    const delPatReg = await invokeApp('POST', '/api/auth/register/patient', {
      body: { name: 'Dummy Delete Patient', email: delPatEmail, password: userPass, phone: '+91 98222 11111' }
    });
    assert(delPatReg.status === 201 && delPatReg.data?.user?.id, 'Dummy Patient created for delete-user test');
    const delPatId = delPatReg.data.user.id;
    const delPatToken = delPatReg.data.token;

    const delDocReg = await invokeApp('POST', '/api/auth/register/doctor', {
      body: {
        name: 'Dr. Dummy Delete',
        email: delDocEmail,
        password: userPass,
        phone: '+91 98222 22222',
        professionalDetails: {
          specialization: 'General Medicine',
          qualifications: 'MBBS, MD',
          experienceYears: 5,
          clinicName: 'Temp Delete Clinic',
          clinicAddress: 'Sector 12, Noida',
          nmcRegistrationNumber: `NMC-DEL-${rand}`
        }
      }
    });
    assert(delDocReg.status === 201 && delDocReg.data?.user?.id, 'Dummy Doctor created for delete-user test');
    const delDocId = delDocReg.data.user.id;
    const delDocToken = delDocReg.data.token;

    const approveDelDoc = await invokeApp('PATCH', `/api/admin/doctors/${delDocId}/approve`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` },
      body: { notes: 'Approved prior to deletion check' }
    });
    assert(approveDelDoc.status === 200, 'Dummy Doctor approved for directory deletion test');

    const docsBeforeDelete = await invokeApp('GET', '/api/doctors');
    assert(
      docsBeforeDelete.status === 200 && docsBeforeDelete.data?.doctors?.some((d) => d.id === delDocId),
      'Dummy Doctor visible in public /api/doctors before deletion'
    );

    const preservedRepRes = await invokeApp('POST', '/api/ai/reports', {
      headers: { Authorization: `Bearer ${delPatToken}` },
      body: {
        id: `rep_keep_${rand}`,
        fileName: 'Preserved_Panel.pdf',
        reportTitle: 'Preserved Lab Record',
        healthScore: 84,
        summary: 'Preserved lab summary'
      }
    });
    const preservedRepId = preservedRepRes.data?.report?.id || preservedRepRes.data?.report?._id;

    const preservedApptRes = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${delPatToken}` },
      body: {
        doctorId: delDocId,
        date: futureDate,
        time: '10:00 AM',
        consultationType: 'In-Person',
        reason: 'Follow-up consult',
        sharedReportIds: preservedRepId ? [preservedRepId] : []
      }
    });
    const preservedApptId = preservedApptRes.data?.appointment?.id || preservedApptRes.data?.appointment?._id;
    assert(Boolean(preservedRepId) && Boolean(preservedApptId), 'Created medical report and appointment for preservation check');

    const delPatOtp = await MongoDb.otps.create({
      userId: delPatId,
      email: delPatEmail,
      otpHash: 'dummy_hash_pat',
      purpose: 'login',
      expiresAt: new Date(Date.now() + 300000).toISOString()
    });
    const delDocOtp = await MongoDb.otps.create({
      userId: delDocId,
      email: delDocEmail,
      otpHash: 'dummy_hash_doc',
      purpose: 'login',
      expiresAt: new Date(Date.now() + 300000).toISOString()
    });

    const ovBeforeRes = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const ovBefore = ovBeforeRes.data?.overview || {};

    // Guards: unauthenticated, patient, sub-admin without permission, invalid ID, not found, self, protected admin
    const unauthDel = await invokeApp('DELETE', `/api/admin/users/${delPatId}`);
    assert(unauthDel.status === 401, 'Unauthenticated DELETE /api/admin/users/:id rejected (HTTP 401)');

    const patDel = await invokeApp('DELETE', `/api/admin/users/${delDocId}`, {
      headers: { Authorization: `Bearer ${delPatToken}` }
    });
    assert(patDel.status === 403, 'Non-admin Patient blocked from DELETE /api/admin/users/:id (HTTP 403)');

    const verifDel = await invokeApp('DELETE', `/api/admin/users/${delPatId}`, {
      headers: { Authorization: `Bearer ${verifToken}` }
    });
    assert(verifDel.status === 403, 'VERIFICATION_ADMIN without users:delete permission blocked (HTTP 403)');

    const badIdDel = await invokeApp('DELETE', '/api/admin/users/invalid$user!id', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(badIdDel.status === 400, 'Invalid user ID rejected on DELETE /api/admin/users/:id (HTTP 400)');

    const missingIdDel = await invokeApp('DELETE', '/api/admin/users/missing_user_99999', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(missingIdDel.status === 404, 'Missing user ID returns HTTP 404 on DELETE /api/admin/users/:id');

    const superMeRes = await invokeApp('GET', '/api/admin/auth/me', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const superMeId = superMeRes.data?.user?.id;
    const selfDel = await invokeApp('DELETE', `/api/admin/users/${superMeId}`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(selfDel.status === 403 && selfDel.data?.code === 'CANNOT_DELETE_SELF', 'Super Admin cannot delete own account (HTTP 403)');

    const adminListForProtect = await invokeApp('GET', '/api/admin/users?role=ADMIN', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const otherAdminUser = (adminListForProtect.data?.users || []).find((u) => u.email === verifAdminEmail);
    const protectedAdminDel = await invokeApp('DELETE', `/api/admin/users/${otherAdminUser.id}`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(
      protectedAdminDel.status === 403 && protectedAdminDel.data?.code === 'PROTECTED_ADMIN_ACCOUNT',
      'Protected Admin/Super Admin accounts cannot be deleted (HTTP 403)'
    );

    // Execute Permanent Delete for Dummy Patient
    const delPatExec = await invokeApp('DELETE', `/api/admin/users/${delPatId}`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(
      delPatExec.status === 200 &&
        delPatExec.data?.success === true &&
        delPatExec.data?.message === 'User deleted successfully.' &&
        delPatExec.data?.cleanup?.userDeleted === true &&
        delPatExec.data?.cleanup?.sessionsRemoved >= 1 &&
        delPatExec.data?.cleanup?.otpsRemoved >= 1 &&
        delPatExec.data?.cleanup?.patientProfilesRemoved >= 1 &&
        delPatExec.data?.cleanup?.healthIdsRemoved >= 1,
      'Super Admin permanently deletes dummy Patient and removes credentials, sessions, OTPs, and profile'
    );

    const patDbAfter = await MongoDb.users.findById(delPatId);
    const patProfAfter = await MongoDb.patients.find({ userId: delPatId });
    const patHealthAfter = await MongoDb.healthIds.find({ userId: delPatId });
    const patSessAfter = await MongoDb.sessions.find({ userId: delPatId });
    const patOtpByIdAfter = await MongoDb.otps.findById(delPatOtp._id || delPatOtp.id);
    const patOtpActiveAfter = await MongoDb.otps.findLatestActive(delPatEmail, 'login');
    assert(
      !patDbAfter &&
        patProfAfter.length === 0 &&
        patHealthAfter.length === 0 &&
        patSessAfter.length === 0 &&
        !patOtpByIdAfter &&
        !patOtpActiveAfter,
      'Deleted Patient user, profile, HealthId, sessions, and OTPs are completely absent from DB'
    );

    const delPatLoginAfter = await invokeApp('POST', '/api/auth/login', {
      body: { email: delPatEmail, password: userPass }
    });
    assert(delPatLoginAfter.status === 401, 'Deleted Patient account cannot log in (HTTP 401)');

    const delPatJwtAfter = await invokeApp('GET', '/api/auth/me', {
      headers: { Authorization: `Bearer ${delPatToken}` }
    });
    assert(delPatJwtAfter.status === 401 || delPatJwtAfter.status === 404, 'Deleted Patient previous JWT rejected');

    const ovAfterPatRes = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const ovAfterPat = ovAfterPatRes.data?.overview || {};
    assert(
      ovAfterPat.totalUsers === ovBefore.totalUsers - 1 &&
        ovAfterPat.totalPatients === ovBefore.totalPatients - 1 &&
        ovAfterPat.totalDoctors === ovBefore.totalDoctors,
      'Dashboard overview counts decrement accurately after Patient deletion'
    );

    // Execute Permanent Delete for Dummy Doctor
    const delDocExec = await invokeApp('DELETE', `/api/admin/users/${delDocId}`, {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    assert(
      delDocExec.status === 200 &&
        delDocExec.data?.success === true &&
        delDocExec.data?.message === 'User deleted successfully.' &&
        delDocExec.data?.cleanup?.userDeleted === true &&
        delDocExec.data?.cleanup?.sessionsRemoved >= 1 &&
        delDocExec.data?.cleanup?.otpsRemoved >= 1 &&
        delDocExec.data?.cleanup?.doctorProfilesRemoved >= 1,
      'Super Admin permanently deletes dummy Doctor and removes credentials, sessions, OTPs, and doctor profile'
    );

    const docDbAfter = await MongoDb.users.findById(delDocId);
    const docProfAfter = await MongoDb.doctors.find({ userId: delDocId });
    const docSessAfter = await MongoDb.sessions.find({ userId: delDocId });
    const docOtpByIdAfter = await MongoDb.otps.findById(delDocOtp._id || delDocOtp.id);
    const docOtpActiveAfter = await MongoDb.otps.findLatestActive(delDocEmail, 'login');
    assert(
      !docDbAfter &&
        docProfAfter.length === 0 &&
        docSessAfter.length === 0 &&
        !docOtpByIdAfter &&
        !docOtpActiveAfter,
      'Deleted Doctor user, profile, sessions, and OTPs are completely absent from DB'
    );

    const delDocLoginAfter = await invokeApp('POST', '/api/auth/login', {
      body: { email: delDocEmail, password: userPass }
    });
    assert(delDocLoginAfter.status === 401, 'Deleted Doctor account cannot log in (HTTP 401)');

    const delDocJwtAfter = await invokeApp('GET', '/api/auth/me', {
      headers: { Authorization: `Bearer ${delDocToken}` }
    });
    assert(delDocJwtAfter.status === 401 || delDocJwtAfter.status === 404, 'Deleted Doctor previous JWT rejected');

    const docsAfterDelete = await invokeApp('GET', '/api/doctors');
    assert(
      docsAfterDelete.status === 200 && !docsAfterDelete.data?.doctors?.some((d) => d.id === delDocId),
      'Deleted Doctor removed from public /api/doctors directory'
    );

    const ovAfterDocRes = await invokeApp('GET', '/api/admin/overview', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const ovAfterDoc = ovAfterDocRes.data?.overview || {};
    assert(
      ovAfterDoc.totalUsers === ovAfterPat.totalUsers - 1 &&
        ovAfterDoc.totalDoctors === ovAfterPat.totalDoctors - 1,
      'Dashboard overview counts decrement accurately after Doctor deletion'
    );

    // Verify unrelated user, preserved MedicalReport, preserved Appointment, and privacy-safe Audit Log
    const unrelatedPatStillHere = await MongoDb.users.findById(patId);
    const keptReport = await MongoDb.medicalReports.findById(preservedRepId);
    const keptAppt = await MongoDb.appointments.findById(preservedApptId);
    assert(
      Boolean(unrelatedPatStillHere) && Boolean(keptReport) && Boolean(keptAppt),
      'Existing medical reports, appointments, and unrelated users remain preserved after user deletion'
    );

    const auditLogsRes = await invokeApp('GET', '/api/admin/security-logs', {
      headers: { Authorization: `Bearer ${freshAdminToken}` }
    });
    const delAuditEntries = (auditLogsRes.data?.logs || []).filter((l) => l.action === 'ADMIN_USER_PERMANENTLY_DELETED');
    const patAudit = delAuditEntries.find((l) => l.targetId === delPatId);
    const docAudit = delAuditEntries.find((l) => l.targetId === delDocId);
    const delAuditSerialized = JSON.stringify({ patAudit, docAudit });
    assert(
      Boolean(patAudit) &&
        Boolean(docAudit) &&
        !delAuditSerialized.includes(delPatEmail) &&
        !delAuditSerialized.includes(delDocEmail) &&
        !delAuditSerialized.includes('Dummy Delete Patient') &&
        !delAuditSerialized.includes('Dr. Dummy Delete'),
      'Privacy-conscious admin audit log records user deletion without unnecessary PII'
    );

  } finally {
    if (fs.existsSync(localDbPath)) fs.unlinkSync(localDbPath);
    if (hadLocalDb && backupLocalDb !== null) {
      fs.writeFileSync(localDbPath, backupLocalDb, 'utf8');
    }
  }

  console.log('\n==============================================================');
  console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
  console.log('==============================================================\n');
  process.exit(failed > 0 ? 1 : 0);
};

run().catch((err) => {
  console.error('Admin test runner crashed:', err);
  process.exit(1);
});
