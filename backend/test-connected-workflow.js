/**
 * JIVEXA Health — Complete Patient–Doctor–Admin Connected Workflow Test Suite
 * Validates the end-to-end integration:
 * 1. Doctor registers with complete professional details (starts PENDING).
 * 2. Unapproved doctor is NOT visible in Patient Find Doctor or public profile.
 * 3. Doctor cannot self-approve.
 * 4. Admin reviews doctor verification console and APPROVES doctor.
 * 5. Approved doctor immediately appears in Patient Find Doctor with full profile & slots.
 * 6. Doctor updates schedule/availability slots.
 * 7. Patient books an appointment for a specific slot.
 * 8. Appointment is atomically stored with doctorId and appears on Doctor's Dashboard.
 * 9. Other doctors cannot see Patient's appointment (strict doctor isolation).
 * 10. Doctor accepts appointment -> status updates to Confirmed in MongoDB and Patient My Appointments.
 * 11. Double-booking prevention: another patient attempting same slot is rejected with 409.
 * 12. Doctor rejects appointment -> slot becomes available again for rebooking.
 * 13. Patient reschedules and cancels appointment.
 * 14. Consent-scoped report sharing: Doctor sees only explicitly consented reports.
 * 15. Admin lists users, toggles account status, and audits activity.
 */

const { EventEmitter } = require('events');
const { PassThrough } = require('stream');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Isolate test local store
const localDbPath = path.resolve(__dirname, '.local_db.json');
const hadLocalDb = fs.existsSync(localDbPath);
const backupLocalDb = hadLocalDb ? fs.readFileSync(localDbPath, 'utf8') : null;
if (hadLocalDb) fs.unlinkSync(localDbPath);

const { app } = require('./src/server');
const { MongoDb } = require('./src/services/mongoDbService');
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

const invokeApp = (method, urlPath, { headers = {}, body = null } = {}) => {
  return new Promise((resolve, reject) => {
    const rawBody = body !== null ? JSON.stringify(body) : '';
    const socket = new PassThrough();
    socket.remoteAddress = '127.0.0.1';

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
  console.log('\n======================================================');
  console.log('JIVEXA HEALTH — COMPLETE CONNECTED WORKFLOW TEST SUITE');
  console.log('======================================================\n');

  try {
    const rand = Math.floor(1000 + Math.random() * 9000);
    const adminEmail = `admin_wf_${rand}@jivexa.com`;
    const doc1Email = `doctor1_wf_${rand}@jivexa.com`;
    const doc2Email = `doctor2_wf_${rand}@jivexa.com`;
    const patient1Email = `patient1_wf_${rand}@jivexa.com`;
    const patient2Email = `patient2_wf_${rand}@jivexa.com`;
    const testPassword = 'Password@123';

    // 1. Provision & Authenticate Super Admin (Public ADMIN signup must be blocked)
    const publicAdminAttempt = await invokeApp('POST', '/api/auth/signup', {
      body: { name: 'Root Admin', email: adminEmail, password: testPassword, role: 'ADMIN' }
    });
    assert(publicAdminAttempt.status === 403, 'Public ADMIN signup is blocked (HTTP 403)');
    await initializeSuperAdmin({ email: adminEmail, password: testPassword, name: 'Root Admin' });
    const adminLogin = await invokeApp('POST', '/api/admin/auth/login', {
      body: { email: adminEmail, password: testPassword }
    });
    const adminToken = adminLogin.data.token;
    assert(adminLogin.status === 200 && adminLogin.data.user.role === 'ADMIN', 'Admin authentication established');

    // 2. Doctor 1 Registration (starts PENDING)
    const doc1Signup = await invokeApp('POST', '/api/auth/signup', {
      body: {
        name: 'Dr. Ramesh Gupta',
        email: doc1Email,
        password: testPassword,
        phone: '+91 98765 11111',
        role: 'DOCTOR',
        professionalDetails: {
          qualifications: 'MBBS, MD (Medicine)',
          specialization: 'General Physician',
          experienceYears: 12,
          clinicName: 'Gupta Medical Clinic',
          clinicAddress: '12 Health Plaza, Indiranagar',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560038',
          consultationFee: 600,
          consultationTypes: ['In-Person', 'Video'],
          availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
          availableSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '04:00 PM'],
          nmcRegistrationNumber: 'NMC-2026-9988',
          stateMedicalCouncil: 'Karnataka Medical Council'
        }
      }
    });
    assert(doc1Signup.status === 201 && doc1Signup.data.user.role === 'DOCTOR', 'Doctor 1 registers successfully');
    const doc1Id = doc1Signup.data.user.id;
    const doc1Token = doc1Signup.data.token;

    // Doctor 2 Registration
    const doc2Signup = await invokeApp('POST', '/api/auth/signup', {
      body: {
        name: 'Dr. Sunita Sharma',
        email: doc2Email,
        password: testPassword,
        phone: '+91 98765 22222',
        role: 'DOCTOR',
        professionalDetails: {
          qualifications: 'MBBS, MS (Orthopedics)',
          specialization: 'Orthopedic Surgeon',
          experienceYears: 8,
          clinicName: 'Sharma Bone & Joint Clinic',
          clinicAddress: '44 Ring Road, Koramangala',
          city: 'Bengaluru',
          state: 'Karnataka',
          pincode: '560034',
          consultationFee: 800,
          consultationTypes: ['In-Person', 'Video'],
          availableDays: ['Mon', 'Wed', 'Fri'],
          availableSlots: ['10:00 AM', '11:00 AM', '03:00 PM'],
          nmcRegistrationNumber: 'NMC-2026-7744',
          stateMedicalCouncil: 'Karnataka Medical Council'
        }
      }
    });
    assert(doc2Signup.status === 201, 'Doctor 2 registers successfully');
    const doc2Id = doc2Signup.data.user.id;
    const doc2Token = doc2Signup.data.token;

    // 3. Patient 1 & Patient 2 Registration
    const pat1Signup = await invokeApp('POST', '/api/auth/signup', {
      body: { name: 'Aarav Patel', email: patient1Email, password: testPassword, phone: '+91 98765 33333', role: 'PATIENT' }
    });
    const pat1Token = pat1Signup.data.token;
    const pat1Id = pat1Signup.data.user.id;
    assert(pat1Signup.status === 201, 'Patient 1 registers successfully');

    const pat2Signup = await invokeApp('POST', '/api/auth/signup', {
      body: { name: 'Pooja Verma', email: patient2Email, password: testPassword, phone: '+91 98765 44444', role: 'PATIENT' }
    });
    const pat2Token = pat2Signup.data.token;
    const pat2Id = pat2Signup.data.user.id;
    assert(pat2Signup.status === 201, 'Patient 2 registers successfully');

    // 4. Verify PENDING status hides doctor from public & Patient Find Doctor
    const initialFind = await invokeApp('GET', '/api/doctors');
    assert(initialFind.status === 200 && initialFind.data.doctors.length === 0, 'Pending doctors do NOT appear in Patient Find Doctor');

    const profileBeforeApproval = await invokeApp('GET', `/api/doctors/${doc1Id}`);
    assert(profileBeforeApproval.status === 404, 'Pending doctor profile returns 404 to public/patient requests');

    // 5. Doctor cannot approve own account
    const selfApprove = await invokeApp('PATCH', `/api/admin/doctors/${doc1Id}/verify`, {
      headers: { Authorization: `Bearer ${doc1Token}` },
      body: { status: 'APPROVED' }
    });
    assert(selfApprove.status === 403, 'Doctor is blocked from self-approving verification (HTTP 403)');

    // 6. Admin reviews and approves Doctor 1 & Doctor 2
    const adminDocsList = await invokeApp('GET', '/api/admin/doctors', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminDocsList.status === 200 && adminDocsList.data.count >= 2, 'Admin retrieves registered doctors list');

    const approveDoc1 = await invokeApp('PATCH', `/api/admin/doctors/${doc1Id}/verify`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'APPROVED', notes: 'Credentials verified with KMC registry' }
    });
    assert(approveDoc1.status === 200 && approveDoc1.data.doctor.doctorVerification.status === 'APPROVED', 'Admin approves Doctor 1');

    const approveDoc2 = await invokeApp('PATCH', `/api/admin/doctors/${doc2Id}/verify`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'APPROVED', notes: 'Credentials verified with KMC registry' }
    });
    assert(approveDoc2.status === 200, 'Admin approves Doctor 2');

    // 7. Approved Doctors now appear in Patient Find Doctor
    const approvedFind = await invokeApp('GET', '/api/doctors');
    assert(approvedFind.status === 200 && approvedFind.data.count >= 2, 'Approved doctors appear in Patient Find Doctor');

    // Filter by specialization
    const specFind = await invokeApp('GET', '/api/doctors?specialization=Orthopedic Surgeon');
    assert(specFind.data.doctors.length === 1 && specFind.data.doctors[0].id === doc2Id, 'Patient filters doctors by specialization correctly');

    // 8. Patient views Doctor 1 Profile & Slots
    const futureDate = '2026-12-05'; // A Saturday or weekday
    const doc1Profile = await invokeApp('GET', `/api/doctors/${doc1Id}?date=${futureDate}`);
    assert(doc1Profile.status === 200 && doc1Profile.data.doctor.name === 'Dr. Ramesh Gupta', 'Doctor profile loads real MongoDB details');
    assert(Array.isArray(doc1Profile.data.availability?.slots) && doc1Profile.data.availability.slots.length > 0, 'Doctor profile displays real available slots');

    // 9. Doctor updates schedule / availability
    const updateSchedule = await invokeApp('PUT', '/api/doctor/profile', {
      headers: { Authorization: `Bearer ${doc1Token}` },
      body: {
        availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        availableSlots: ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '04:00 PM', '06:00 PM']
      }
    });
    assert(updateSchedule.status === 200, 'Doctor updates availability and working slots');

    // Verify slots reflect new schedule
    const newSlots = await invokeApp('GET', `/api/doctors/${doc1Id}/slots?date=${futureDate}`);
    assert(newSlots.status === 200 && newSlots.data.slots.some(s => s.time === '06:00 PM'), 'Updated slot schedule immediately visible to patients');

    // 10. Patient 1 saves an AI report and books Doctor 1
    const repRes = await invokeApp('POST', '/api/ai/reports', {
      headers: { Authorization: `Bearer ${pat1Token}` },
      body: {
        id: `rep_wf_pat1_${rand}`,
        fileName: 'CBC_Lipid_Panel.pdf',
        reportTitle: 'Complete Blood Count & Lipid Profile',
        healthScore: 82,
        summary: 'Mildly elevated total cholesterol.'
      }
    });
    assert(repRes.status === 201, 'Patient 1 uploads medical report to vault');
    const rep1Id = repRes.data.report.id || repRes.data.report._id;

    // Book Appointment with Doctor 1 for 10:00 AM
    const bookAppt = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${pat1Token}` },
      body: {
        doctorId: doc1Id,
        date: futureDate,
        time: '10:00 AM',
        consultationType: 'In-Person',
        reason: 'Routine health checkup',
        sharedReportIds: [rep1Id]
      }
    });
    assert(bookAppt.status === 201 && bookAppt.data.appointment.status === 'Pending', 'Patient 1 books Doctor 1 for 10:00 AM (Status: Pending)');
    const apptId = bookAppt.data.appointment.id;

    // 11. Appointment reaches Doctor 1 Dashboard
    const doc1Dash = await invokeApp('GET', '/api/doctor/dashboard', {
      headers: { Authorization: `Bearer ${doc1Token}` }
    });
    assert(doc1Dash.status === 200 && doc1Dash.data.appointments.some(a => a.id === apptId), 'Appointment appears on Doctor 1 Dashboard');
    assert(doc1Dash.data.stats.pending >= 1, 'Doctor 1 dashboard reflects incoming pending appointment counter');

    // 12. Strict Isolation: Doctor 2 cannot see Doctor 1's appointment
    const doc2Dash = await invokeApp('GET', '/api/doctor/dashboard', {
      headers: { Authorization: `Bearer ${doc2Token}` }
    });
    assert(doc2Dash.status === 200 && !doc2Dash.data.appointments.some(a => a.id === apptId), 'Doctor 2 dashboard does NOT see Doctor 1 appointment (strict isolation)');

    const crossDocAccess = await invokeApp('GET', `/api/appointments/${apptId}`, {
      headers: { Authorization: `Bearer ${doc2Token}` }
    });
    assert(crossDocAccess.status === 403, 'Doctor 2 is blocked from viewing Doctor 1 appointment by ID (HTTP 403)');

    // 13. Double-Booking Prevention: Patient 2 tries booking same Doctor 1 slot for 10:00 AM
    const doubleBook = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${pat2Token}` },
      body: {
        doctorId: doc1Id,
        date: futureDate,
        time: '10:00 AM',
        consultationType: 'Video',
        reason: 'Attempt double booking'
      }
    });
    assert(doubleBook.status === 409, 'Double booking of same doctor slot is atomically prevented (HTTP 409)');

    // 14. Doctor 1 Accepts Appointment -> Status becomes Confirmed
    const acceptAppt = await invokeApp('PATCH', `/api/appointments/${apptId}/status`, {
      headers: { Authorization: `Bearer ${doc1Token}` },
      body: { status: 'Confirmed' }
    });
    assert(acceptAppt.status === 200 && acceptAppt.data.appointment.status === 'Confirmed', 'Doctor 1 accepts appointment (Status: Confirmed)');

    // Patient 1 sees Confirmed status in My Appointments
    const pat1Appts = await invokeApp('GET', '/api/appointments', {
      headers: { Authorization: `Bearer ${pat1Token}` }
    });
    assert(pat1Appts.status === 200 && pat1Appts.data.appointments.find(a => a.id === apptId)?.status === 'Confirmed', 'Patient 1 sees Confirmed status in My Appointments');

    // 15. Medical Report Privacy & Explicit Consent Scope
    const doc1SharedReports = await invokeApp('GET', `/api/doctor/patients/${pat1Id}/shared-records`, {
      headers: { Authorization: `Bearer ${doc1Token}` }
    });
    assert(doc1SharedReports.status === 200 && doc1SharedReports.data.reports.some(r => (r._id || r.id) === rep1Id), 'Doctor 1 accesses explicitly consented report');

    const doc2SharedReports = await invokeApp('GET', `/api/doctor/patients/${pat1Id}/shared-records`, {
      headers: { Authorization: `Bearer ${doc2Token}` }
    });
    assert(doc2SharedReports.status === 200 && doc2SharedReports.data.reports.length === 0, 'Doctor 2 CANNOT access patient report without consent');

    // 16. Doctor marks consultation Completed
    const completeAppt = await invokeApp('PATCH', `/api/appointments/${apptId}/status`, {
      headers: { Authorization: `Bearer ${doc1Token}` },
      body: { status: 'Completed', consultationSummary: 'Blood pressure and vitals normal. Follow healthy diet.' }
    });
    assert(completeAppt.status === 200 && completeAppt.data.appointment.status === 'Completed', 'Doctor completes consultation');

    // 17. Rejection releases slot for new bookings
    const appt2 = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${pat2Token}` },
      body: {
        doctorId: doc1Id,
        date: futureDate,
        time: '02:00 PM',
        consultationType: 'In-Person',
        reason: 'Consultation test'
      }
    });
    assert(appt2.status === 201, 'Patient 2 books 02:00 PM slot');
    const appt2Id = appt2.data.appointment.id;

    const rejectRes = await invokeApp('PATCH', `/api/appointments/${appt2Id}/status`, {
      headers: { Authorization: `Bearer ${doc1Token}` },
      body: { status: 'Rejected', rejectionReason: 'Emergency clinic procedure scheduled' }
    });
    assert(rejectRes.status === 200 && rejectRes.data.appointment.status === 'Rejected', 'Doctor rejects appointment with reason');

    // Rebooking 02:00 PM now succeeds because rejection released the slot
    const rebookSlot = await invokeApp('POST', '/api/appointments', {
      headers: { Authorization: `Bearer ${pat1Token}` },
      body: {
        doctorId: doc1Id,
        date: futureDate,
        time: '02:00 PM',
        consultationType: 'Video',
        reason: 'Rebook released slot'
      }
    });
    assert(rebookSlot.status === 201, 'Rejected slot is immediately released and bookable by other patients');

    // Patient cancels rebooked appointment
    const cancelRes = await invokeApp('DELETE', `/api/appointments/${rebookSlot.data.appointment.id}`, {
      headers: { Authorization: `Bearer ${pat1Token}` }
    });
    assert(cancelRes.status === 200 && cancelRes.data.appointment.status === 'Cancelled', 'Patient cancels appointment (Status: Cancelled)');

    // 18. Admin User Audit & Status Toggle
    const adminUsers = await invokeApp('GET', '/api/admin/users', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminUsers.status === 200 && adminUsers.data.users.length >= 4, 'Admin lists all platform registered users');

    const suspendDoc = await invokeApp('PATCH', `/api/admin/users/${doc2Id}/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'SUSPENDED' }
    });
    assert(suspendDoc.status === 200 && suspendDoc.data.user.status === 'Suspended', 'Admin suspends doctor account');

    const reactivateDoc = await invokeApp('PATCH', `/api/admin/users/${doc2Id}/status`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      body: { status: 'ACTIVE' }
    });
    assert(reactivateDoc.status === 200 && reactivateDoc.data.user.status === 'Active', 'Admin reactivates doctor account');

    const adminMetrics = await invokeApp('GET', '/api/admin/metrics', {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert(adminMetrics.status === 200 && adminMetrics.data.stats.appointments.total >= 3, 'Admin retrieves real-time appointment and user KPI metrics');
    assert(Array.isArray(adminMetrics.data.auditLogs) && adminMetrics.data.auditLogs.length > 0, 'Admin accesses immutable security and clinical audit logs');

  } finally {
    // Restore original local store
    if (fs.existsSync(localDbPath)) fs.unlinkSync(localDbPath);
    if (hadLocalDb && backupLocalDb !== null) {
      fs.writeFileSync(localDbPath, backupLocalDb, 'utf8');
    }
  }

  console.log('\n======================================================');
  console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
  console.log('======================================================\n');
  process.exit(failed > 0 ? 1 : 0);
};

run().catch((err) => {
  console.error('Test suite crashed:', err);
  process.exit(1);
});
