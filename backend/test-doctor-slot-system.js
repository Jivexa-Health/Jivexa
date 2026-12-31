/**
 * JIVEXA Health — Doctor Automatic Appointment Slot System Test Suite
 * Tests automatic 15-minute slot generation, multiple breaks, per-weekday timings,
 * weekly offs, blocked dates, Asia/Kolkata past-slot enforcement, schedule updates
 * preserving confirmed appointments, cancelled slot release, approval gating,
 * and concurrent duplicate booking prevention against isolated local storage.
 */

const { EventEmitter } = require('events');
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
const scheduleService = require('./src/services/doctorScheduleService');

let passed = 0;
let failed = 0;

const assert = (cond, name, details = '') => {
  if (cond) {
    console.log(`  PASS: ${name}${details ? ` (${details})` : ''}`);
    passed++;
  } else {
    console.error(`  FAIL: ${name}${details ? ` (${details})` : ''}`);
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
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      return origWrite(chunk, ...args);
    };

    res.end = (chunk, ...args) => {
      if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      const text = Buffer.concat(chunks).toString('utf8');
      let json = null;
      try {
        json = JSON.parse(text);
      } catch {}
      const out = { status: res.statusCode, headers: res.getHeaders(), data: json, raw: text };
      origEnd(chunk, ...args);
      resolve(out);
      return res;
    };

    app(req, res, (err) => {
      if (err) return reject(err);
      if (!res.headersSent) {
        res.statusCode = 404;
        res.end(JSON.stringify({ error: 'Not found' }));
      }
    });
  });
};

// Helper to find upcoming weekday date from IST today
const findUpcomingDateByWeekday = (targetAbbrev, startOffsetDays = 1) => {
  const istToday = scheduleService.getIstTodayStr();
  for (let i = startOffsetDays; i <= startOffsetDays + 14; i += 1) {
    const candidate = scheduleService.addDaysToDateStr(istToday, i);
    if (scheduleService.getDayAbbrev(candidate) === targetAbbrev) {
      return candidate;
    }
  }
  return scheduleService.addDaysToDateStr(istToday, startOffsetDays);
};

async function runTests() {
  const ts = Date.now();
  const password = 'SlotTest@2026!';
  const patient1Email = `slot.patient1.${ts}@example.com`;
  const patient2Email = `slot.patient2.${ts}@example.com`;
  const docEmail = `slot.doctor.${ts}@example.com`;
  const adminEmail = `slot.admin.${ts}@example.com`;

  console.log('\n======================================================');
  console.log('JIVEXA HEALTH — AUTOMATIC SLOT SYSTEM TEST SUITE');
  console.log('======================================================\n');

  try {
    // 1. Unit verification of 9 AM - 8 PM + 1 PM - 2 PM Lunch Break + Sunday Off (exact 40 slots)
    {
      const defaultCheck = scheduleService.validateAndNormalizeAvailabilitySchedule({
        openingTime: '09:00',
        closingTime: '20:00',
        slotDurationMinutes: 15,
        workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        weeklyOffDays: ['Sun'],
        breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }]
      });
      assert(!defaultCheck.error, '9:00 AM–8:00 PM schedule with 1–2 PM break validates cleanly');
      const mondaySlots = scheduleService.generateDailyRawSlots(defaultCheck.schedule.daySchedules.Mon, 15);
      assert(
        mondaySlots.slots.length === 40,
        '9:00 AM–8:00 PM with 1 PM–2 PM break produces exact 40 15-min slots',
        `got ${mondaySlots.slots.length}`
      );
      assert(
        mondaySlots.slots[0]?.time === '9:00 AM – 9:15 AM' &&
          mondaySlots.slots[1]?.time === '9:15 AM – 9:30 AM' &&
          mondaySlots.slots[2]?.time === '9:30 AM – 9:45 AM' &&
          mondaySlots.slots[3]?.time === '9:45 AM – 10:00 AM',
        'Generated morning slot sequence matches 9:00 AM–10:00 AM format cleanly'
      );
      const hasLunchSlot = mondaySlots.slots.some(
        (s) => s.startMinutes >= 780 && s.startMinutes < 840
      );
      assert(!hasLunchSlot, 'Zero slots generated inside 1:00 PM – 2:00 PM break period');
      assert(
        mondaySlots.slots[mondaySlots.slots.length - 1]?.time === '7:45 PM – 8:00 PM',
        'Last generated slot ends exactly at 8:00 PM closing time'
      );

      // Multiple breaks verification
      const multiBreakCheck = scheduleService.validateAndNormalizeAvailabilitySchedule({
        openingTime: '09:00',
        closingTime: '18:00',
        slotDurationMinutes: 15,
        breaks: [
          { startTime: '11:00', endTime: '11:15', label: 'Morning Tea' },
          { startTime: '13:00', endTime: '14:00', label: 'Lunch' },
          { startTime: '16:30', endTime: '16:45', label: 'Evening Break' }
        ]
      });
      const multiSlots = scheduleService.generateDailyRawSlots(multiBreakCheck.schedule.daySchedules.Mon, 15);
      // 9h = 36 slots minus (1 + 4 + 1) = 30 slots
      assert(
        multiSlots.slots.length === 30,
        'Multiple breaks per day exclude every break interval cleanly',
        `got ${multiSlots.slots.length}`
      );

      // IST past-slot enforcement determinism
      const fakeDoctor = {
        _id: 'fake-doc',
        professionalDetails: {
          availabilitySchedule: defaultCheck.schedule,
          blockedDates: []
        }
      };
      // Mock 10:10 AM IST on 2027-01-04 (2027-01-04T04:40:00.000Z === 10:10 IST)
      const istMorningNow = new Date('2027-01-04T04:40:00.000Z');
      const istParts = scheduleService.getIstNowParts(istMorningNow);
      assert(
        istParts.dateStr === '2027-01-04' && istParts.minutesOfDay === 610,
        'Asia/Kolkata clock conversion calculates 10:10 AM IST deterministically',
        `${istParts.dateStr} ${istParts.minutesOfDay}m`
      );
      const istTodayAvail = scheduleService.buildDoctorAvailabilityForDate({
        doctorUser: fakeDoctor,
        dateStr: '2027-01-04',
        existingAppts: [],
        now: istMorningNow
      });
      const slot1000 = istTodayAvail.slots.find((s) => s.time === '10:00 AM – 10:15 AM');
      const slot1015 = istTodayAvail.slots.find((s) => s.time === '10:15 AM – 10:30 AM');
      assert(
        slot1000 && slot1000.available === false && slot1000.isPast === true &&
          slot1015 && slot1015.available === true && slot1015.isPast === false,
        'At 10:10 AM IST, 10:00–10:15 is marked past/unavailable while 10:15–10:30 stays available'
      );

      // Cancelled past-hour slot remains unbookable in IST
      const cancelledPastAvail = scheduleService.buildDoctorAvailabilityForDate({
        doctorUser: fakeDoctor,
        dateStr: '2027-01-04',
        existingAppts: [
          { _id: 'a1', date: '2027-01-04', time: '10:00 AM – 10:15 AM', status: 'Cancelled', activeSlot: false },
          { _id: 'a2', date: '2027-01-04', time: '11:00 AM – 11:15 AM', status: 'Cancelled', activeSlot: false }
        ],
        now: istMorningNow
      });
      const cancelledPastSlot = cancelledPastAvail.slots.find((s) => s.time === '10:00 AM – 10:15 AM');
      const cancelledFutureSlot = cancelledPastAvail.slots.find((s) => s.time === '11:00 AM – 11:15 AM');
      assert(
        cancelledPastSlot && cancelledPastSlot.available === false &&
          cancelledFutureSlot && cancelledFutureSlot.available === true,
        'Cancelled past slot stays closed in IST while cancelled future slot reopens'
      );

      // Validate overlapping breaks and conflicting workingDays/weeklyOffDays
      const overlapBreak = scheduleService.validateAndNormalizeAvailabilitySchedule({
        openingTime: '09:00',
        closingTime: '18:00',
        breaks: [
          { startTime: '13:00', endTime: '14:00' },
          { startTime: '13:30', endTime: '14:30' }
        ]
      });
      const conflictDays = scheduleService.validateAndNormalizeAvailabilitySchedule({
        workingDays: ['Mon', 'Sun'],
        weeklyOffDays: ['Sun']
      });
      assert(
        Boolean(overlapBreak.error) && Boolean(conflictDays.error),
        'Validator rejects overlapping break periods and conflicting working/off days'
      );
    }

    // 2. Register patients & doctor with Availability Schedule (plus custom Saturday timing)
    let patient1Token = '';
    let patient2Token = '';
    let docToken = '';
    let docId = '';
    let adminToken = '';

    {
      const p1 = await invokeApp('POST', '/api/auth/signup', {
        body: { name: 'Rohan Sharma', email: patient1Email, password, role: 'PATIENT', age: 30 }
      });
      const p2 = await invokeApp('POST', '/api/auth/signup', {
        body: { name: 'Meera Iyer', email: patient2Email, password, role: 'PATIENT', age: 27 }
      });
      assert(p1.status === 201 && p2.status === 201, 'Two patients registered for booking tests');
      patient1Token = p1.data.token;
      patient2Token = p2.data.token;

      // Reject invalid registration schedule on backend (closing before opening)
      const invalidDoc = await invokeApp('POST', '/api/auth/signup', {
        body: {
          name: 'Dr. Bad Schedule',
          email: `bad.${ts}@example.com`,
          password,
          role: 'DOCTOR',
          phone: '+91 90000 11111',
          professionalDetails: {
            qualifications: 'MBBS',
            specialization: 'General Physician',
            nmcRegistrationNumber: 'NMC-0001',
            clinicName: 'Test Clinic',
            clinicAddress: 'Delhi',
            availabilitySchedule: {
              openingTime: '20:00',
              closingTime: '09:00',
              slotDurationMinutes: 15
            }
          }
        }
      });
      assert(invalidDoc.status === 400, 'Backend rejects invalid doctor signup schedule (HTTP 400)');

      // Register valid doctor with custom Saturday timing & Sunday weekly off
      const validSchedule = {
        slotDurationMinutes: 15,
        workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
        weeklyOffDays: ['Sun'],
        openingTime: '09:00',
        closingTime: '20:00',
        breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }],
        useCustomWeekdaySchedules: true,
        daySchedules: {
          Mon: { enabled: true, openingTime: '09:00', closingTime: '20:00', breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }] },
          Tue: { enabled: true, openingTime: '09:00', closingTime: '20:00', breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }] },
          Wed: { enabled: true, openingTime: '09:00', closingTime: '20:00', breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }] },
          Thu: { enabled: true, openingTime: '09:00', closingTime: '20:00', breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }] },
          Fri: { enabled: true, openingTime: '09:00', closingTime: '20:00', breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }] },
          Sat: { enabled: true, openingTime: '10:00', closingTime: '13:00', breaks: [] },
          Sun: { enabled: false, openingTime: '09:00', closingTime: '20:00', breaks: [] }
        }
      };

      const docReg = await invokeApp('POST', '/api/auth/signup', {
        body: {
          name: 'Dr. Ananya Nair',
          email: docEmail,
          password,
          role: 'DOCTOR',
          phone: '+91 98111 22333',
          professionalDetails: {
            qualifications: 'MBBS, MD (General Medicine)',
            specialization: 'General Physician',
            nmcRegistrationNumber: 'NMC-778899',
            clinicName: 'Jivexa Wellness Clinic',
            clinicAddress: 'Indiranagar, Bengaluru',
            consultationFee: 600,
            consultationTypes: ['In-Person', 'Video'],
            availabilitySchedule: validSchedule
          }
        }
      });
      assert(
        docReg.status === 201 && docReg.data?.user?.professionalDetails?.slotDurationMinutes === 15,
        'Doctor registration persists automatic 15-min availabilitySchedule'
      );
      docToken = docReg.data.token;
      docId = docReg.data.user.id;

      // Before approval: slots endpoint MUST return 404
      const monDate = findUpcomingDateByWeekday('Mon', 2);
      const pendingSlotsRes = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${monDate}`);
      assert(pendingSlotsRes.status === 404, 'Unverified doctor slots are NOT publicly accessible (404)');

      // Admin approves doctor
      await initializeSuperAdmin({ email: adminEmail, password, name: 'Slot Admin' });
      const adminLogin = await invokeApp('POST', '/api/admin/auth/login', {
        body: { email: adminEmail, password }
      });
      adminToken = adminLogin.data.token;

      const verifyRes = await invokeApp('PATCH', `/api/admin/doctors/${docId}/verify`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { status: 'APPROVED', notes: 'Verified for auto-slot test' }
      });
      assert(verifyRes.status === 200 && verifyRes.data?.doctor?.verificationStatus === 'APPROVED', 'Admin approves doctor for public booking');
    }

    // 3. Public Slot Generation, Custom Weekday Timings, Weekly Offs & Break Exclusions
    const mondayDate = findUpcomingDateByWeekday('Mon', 2);
    const saturdayDate = findUpcomingDateByWeekday('Sat', 2);
    const sundayDate = findUpcomingDateByWeekday('Sun', 2);

    {
      const monRes = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${mondayDate}`);
      assert(
        monRes.status === 200 &&
          monRes.data.slots.length === 40 &&
          monRes.data.slotDurationMinutes === 15 &&
          monRes.data.timezone === 'Asia/Kolkata' &&
          monRes.data.breaks.length === 1,
        'Approved doctor returns 40 automatic slots + break period on Monday',
        `slots=${monRes.data?.slots?.length}`
      );

      const satRes = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${saturdayDate}`);
      assert(
        satRes.status === 200 &&
          satRes.data.slots.length === 12 &&
          satRes.data.slots[0].time === '10:00 AM – 10:15 AM' &&
          satRes.data.slots[11].time === '12:45 PM – 1:00 PM',
        'Custom Saturday hours (10 AM–1 PM) generate 12 slots automatically',
        `slots=${satRes.data?.slots?.length}`
      );

      const sunRes = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${sundayDate}`);
      assert(
        sunRes.status === 200 &&
          sunRes.data.isWeeklyOff === true &&
          sunRes.data.dayAvailable === false &&
          sunRes.data.slots.length === 0,
        'Weekly off day (Sunday) generates zero bookable slots'
      );

      // Patient cannot book weekly off day or break slot or past date
      const sunBook = await invokeApp('POST', '/api/appointments', {
        headers: { Authorization: `Bearer ${patient1Token}` },
        body: { doctorId: docId, date: sundayDate, time: '9:00 AM – 9:15 AM', consultationType: 'In-Person' }
      });
      assert(sunBook.status === 400, 'Booking on Weekly Off Sunday is rejected (400)');

      const lunchBook = await invokeApp('POST', '/api/appointments', {
        headers: { Authorization: `Bearer ${patient1Token}` },
        body: { doctorId: docId, date: mondayDate, time: '1:15 PM – 1:30 PM', consultationType: 'In-Person' }
      });
      assert(lunchBook.status === 400, 'Booking inside lunch break period is rejected (400)');

      const pastBook = await invokeApp('POST', '/api/appointments', {
        headers: { Authorization: `Bearer ${patient1Token}` },
        body: { doctorId: docId, date: '2020-01-15', time: '9:00 AM – 9:15 AM', consultationType: 'In-Person' }
      });
      assert(pastBook.status === 400, 'Booking on past date is rejected (400)');
    }

    // 4. Atomic Concurrent Double Booking + Confirmation + Cancellation Release
    let confirmedApptId = '';
    {
      const [c1, c2] = await Promise.all([
        invokeApp('POST', '/api/appointments', {
          headers: { Authorization: `Bearer ${patient1Token}` },
          body: {
            doctorId: docId,
            date: mondayDate,
            time: '9:15 AM – 9:30 AM',
            consultationType: 'In-Person',
            reason: 'Routine checkup'
          }
        }),
        invokeApp('POST', '/api/appointments', {
          headers: { Authorization: `Bearer ${patient2Token}` },
          body: {
            doctorId: docId,
            date: mondayDate,
            time: '09:15 AM - 09:30 AM',
            consultationType: 'Video',
            reason: 'Duplicate slot variant check'
          }
        })
      ]);
      const pairStatuses = [c1.status, c2.status].sort();
      assert(
        pairStatuses[0] === 201 && pairStatuses[1] === 409,
        'Concurrent double booking (even with hyphen/zero variant) allows 1 (201) & rejects 2nd (409)',
        pairStatuses.join(', ')
      );
      const winner = c1.status === 201 ? c1 : c2;
      const winnerToken = c1.status === 201 ? patient1Token : patient2Token;
      confirmedApptId = winner.data.appointment.id;

      // Doctor confirms appointment -> slot shows booked
      const confirmRes = await invokeApp('PATCH', `/api/appointments/${confirmedApptId}/status`, {
        headers: { Authorization: `Bearer ${docToken}` },
        body: { status: 'Confirmed' }
      });
      assert(confirmRes.status === 200 && confirmRes.data.appointment.status === 'Confirmed', 'Doctor confirms slot appointment');

      const afterBookSlots = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${mondayDate}`);
      const slot915 = afterBookSlots.data.slots.find((s) => s.time === '9:15 AM – 9:30 AM');
      assert(
        slot915 && slot915.available === false && slot915.status === 'booked',
        'Confirmed slot is marked booked & unavailable publicly'
      );

      // Cancel a separate future slot -> slot releases cleanly
      const cancelTarget = await invokeApp('POST', '/api/appointments', {
        headers: { Authorization: `Bearer ${winnerToken}` },
        body: { doctorId: docId, date: mondayDate, time: '10:30 AM – 10:45 AM', consultationType: 'Video' }
      });
      assert(cancelTarget.status === 201, 'Future slot 10:30–10:45 booked before cancellation test');

      const delRes = await invokeApp('DELETE', `/api/appointments/${cancelTarget.data.appointment.id}`, {
        headers: { Authorization: `Bearer ${winnerToken}` }
      });
      assert(
        delRes.status === 200 && delRes.data.slotReleased === true,
        'Cancelling future appointment marks slotReleased=true'
      );

      const slotsAfterCancel = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${mondayDate}`);
      const slot1030 = slotsAfterCancel.data.slots.find((s) => s.time === '10:30 AM – 10:45 AM');
      assert(slot1030 && slot1030.available === true, 'Cancelled future slot immediately becomes available again');
    }

    // 5. Schedule Update & Blocked Dates Preserve Existing Confirmed Appointments + Calendar View
    {
      // Update Monday hours to 11:00 AM–7:00 PM (which makes existing Confirmed 9:15 AM appointment fall outside new hours!)
      // AND block Tuesday
      const tuesdayDate = scheduleService.addDaysToDateStr(mondayDate, 1);

      const invalidUpdate = await invokeApp('PUT', '/api/doctor/availability', {
        headers: { Authorization: `Bearer ${docToken}` },
        body: {
          availabilitySchedule: {
            slotDurationMinutes: 15,
            openingTime: '10:00',
            closingTime: '18:00',
            breaks: [{ startTime: '08:00', endTime: '09:00' }]
          }
        }
      });
      assert(invalidUpdate.status === 400, 'Backend rejects break period falling outside clinic hours (400)');

      const updateAvailRes = await invokeApp('PUT', '/api/doctor/availability', {
        headers: { Authorization: `Bearer ${docToken}` },
        body: {
          availabilitySchedule: {
            slotDurationMinutes: 15,
            workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
            weeklyOffDays: ['Sun'],
            openingTime: '11:00',
            closingTime: '19:00',
            breaks: [{ startTime: '14:00', endTime: '15:00', label: 'Afternoon Break' }],
            useCustomWeekdaySchedules: false
          },
          blockedDates: [tuesdayDate],
          blockedDateReasons: { [tuesdayDate]: 'CME Conference' }
        }
      });
      assert(updateAvailRes.status === 200, 'Doctor availability & blocked dates updated via PUT /api/doctor/availability');

      // Blocked Tuesday returns 0 public bookable slots & rejects booking
      const tuesSlotsRes = await invokeApp('GET', `/api/doctors/${docId}/slots?date=${tuesdayDate}`);
      assert(
        tuesSlotsRes.status === 200 &&
          tuesSlotsRes.data.isBlockedDate === true &&
          tuesSlotsRes.data.slots.length === 0,
        'Blocked date shows isBlockedDate=true and 0 public slots'
      );

      const tuesBook = await invokeApp('POST', '/api/appointments', {
        headers: { Authorization: `Bearer ${patient1Token}` },
        body: { doctorId: docId, date: tuesdayDate, time: '11:00 AM – 11:15 AM', consultationType: 'In-Person' }
      });
      assert(tuesBook.status === 400, 'Booking on blocked date is rejected (400)');

      // Check Doctor Schedule endpoint shows monthly calendar, weekly overview, AND preserves Confirmed 9:15 AM appointment!
      const docSchedRes = await invokeApp(
        'GET',
        `/api/doctor/schedule?date=${mondayDate}&month=${mondayDate.slice(0, 7)}`,
        { headers: { Authorization: `Bearer ${docToken}` } }
      );
      const preserved = docSchedRes.data?.selectedDay?.preservedAppointments || [];
      assert(
        docSchedRes.status === 200 &&
          Array.isArray(docSchedRes.data.weeklyOverview) &&
          docSchedRes.data.weeklyOverview.length === 7 &&
          Array.isArray(docSchedRes.data.calendarDays) &&
          docSchedRes.data.calendarDays.length >= 28 &&
          preserved.some((a) => String(a.id) === confirmedApptId && a.status === 'Confirmed'),
        'Doctor /api/doctor/schedule returns weekly view, calendar view, and preserves confirmed appointment after schedule change',
        `preserved=${preserved.length}`
      );

      // Block Monday itself -> confirmed 9:15 AM appointment STILL preserved in Doctor Dashboard & preservedAppointments
      const blockMonRes = await invokeApp('PUT', '/api/doctor/availability', {
        headers: { Authorization: `Bearer ${docToken}` },
        body: { blockDate: { date: mondayDate, reason: 'Urgent Surgery' } }
      });
      assert(blockMonRes.status === 200, 'Doctor can block specific date directly');

      const monDashRes = await invokeApp('GET', '/api/doctor/dashboard', {
        headers: { Authorization: `Bearer ${docToken}` }
      });
      assert(
        monDashRes.status === 200 &&
          monDashRes.data.appointments.some((a) => String(a.id) === confirmedApptId && a.status === 'Confirmed'),
        'Blocking a date preserves all existing Confirmed appointments in Doctor Dashboard'
      );
    }

    // 6. Streamlined Doctor Signup -> Complete Profile -> Clinic Availability -> Submit Verification -> Admin Approval
    {
      const onboardDocEmail = `onboard.doctor.${ts}@example.com`;
      const minimalReg = await invokeApp('POST', '/api/auth/signup', {
        body: {
          name: 'Dr. Siddharth Rao',
          email: onboardDocEmail,
          password,
          role: 'DOCTOR',
          phone: '+91 98222 33444'
        }
      });
      assert(
        minimalReg.status === 201 &&
          minimalReg.data?.user?.role === 'DOCTOR' &&
          minimalReg.data?.user?.onboarded === false &&
          minimalReg.data?.user?.onboardingStep === 'PROFILE',
        'Minimal doctor signup succeeds with onboarded=false and onboardingStep=PROFILE'
      );

      const onboardToken = minimalReg.data.token;
      const onboardDocId = minimalReg.data.user.id;

      // Save Step 1: Complete Doctor Profile + Medical Credentials
      const step1Save = await invokeApp('PUT', '/api/doctor/profile', {
        headers: { Authorization: `Bearer ${onboardToken}` },
        body: {
          name: 'Dr. Siddharth Rao',
          phone: '+91 98222 33444',
          qualifications: 'MBBS, MS (Orthopedics)',
          specialization: 'Orthopedic Surgeon',
          nmcRegistrationNumber: 'NMC-ONBOARD-404',
          stateMedicalCouncil: 'Karnataka Medical Council',
          experienceYears: 8,
          clinicName: 'Metro Ortho Care',
          clinicAddress: 'Koramangala 4th Block',
          city: 'Bengaluru',
          consultationFee: 800,
          consultationTypes: ['In-Person', 'Video'],
          verificationDocuments: [
            {
              id: 'doc_cert_1',
              name: 'NMC_Cert.pdf',
              type: 'Medical Registration Certificate (NMC / SMC)',
              documentNumber: 'NMC-ONBOARD-404'
            }
          ],
          onboardingStep: 'AVAILABILITY'
        }
      });
      assert(
        step1Save.status === 200 &&
          step1Save.data?.profile?.onboardingStep === 'AVAILABILITY' &&
          step1Save.data?.profile?.nmcRegistrationNumber === 'NMC-ONBOARD-404',
        'Onboarding Step 1 persists Doctor Profile and medical credentials cleanly'
      );

      // Submit Verification prematurely fails if missing required data? It has profile + schedule, so let's test Step 2 Availability update first
      const step2Save = await invokeApp('PUT', '/api/doctor/availability', {
        headers: { Authorization: `Bearer ${onboardToken}` },
        body: {
          availabilitySchedule: {
            slotDurationMinutes: 20,
            workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
            weeklyOffDays: ['Sat', 'Sun'],
            openingTime: '10:00',
            closingTime: '18:00',
            breaks: [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }]
          },
          onboardingStep: 'AVAILABILITY'
        }
      });
      assert(
        step2Save.status === 200 &&
          step2Save.data?.availabilitySchedule?.slotDurationMinutes === 20,
        'Onboarding Step 2 saves Clinic Availability Schedule cleanly'
      );

      // Step 3: Submit for Verification -> Pending Verification
      const submitRes = await invokeApp('POST', '/api/auth/submit-verification', {
        headers: { Authorization: `Bearer ${onboardToken}` },
        body: {}
      });
      assert(
        submitRes.status === 200 &&
          submitRes.data?.user?.onboarded === true &&
          submitRes.data?.user?.onboardingStep === 'SUBMITTED' &&
          submitRes.data?.verificationStatus === 'PENDING' &&
          submitRes.data?.doctorVerification?.submittedForVerification === true,
        'Submit for Verification marks onboarded=true, onboardingStep=SUBMITTED, status=PENDING'
      );

      // Submitted unapproved doctor must remain hidden from Patient Find Doctor
      const beforeApproveList = await invokeApp('GET', '/api/doctors');
      assert(
        beforeApproveList.status === 200 &&
          !beforeApproveList.data.doctors.some((d) => d.id === onboardDocId),
        'Submitted Pending Verification doctor stays hidden from Patient Find Doctor until Admin approval'
      );

      // Admin reviews and approves -> doctor goes live with 20-min automatic slots
      const adminDoctors = await invokeApp('GET', '/api/admin/doctors', {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      const queuedDoc = (adminDoctors.data?.doctors || []).find((d) => d.id === onboardDocId);
      assert(
        Boolean(queuedDoc) &&
          Array.isArray(queuedDoc.doctorVerification?.verificationDocuments) &&
          queuedDoc.doctorVerification.verificationDocuments.length === 1,
        'Admin review queue displays submitted doctor profile and attached credentials'
      );

      const approveOnboarded = await invokeApp('PATCH', `/api/admin/doctors/${onboardDocId}/verify`, {
        headers: { Authorization: `Bearer ${adminToken}` },
        body: { status: 'APPROVED', notes: 'Credentials verified in onboarding flow test' }
      });
      assert(approveOnboarded.status === 200, 'Admin approves onboarded doctor');

      const wedDate = findUpcomingDateByWeekday('Wed', 2);
      const liveSlotsRes = await invokeApp('GET', `/api/doctors/${onboardDocId}/slots?date=${wedDate}`);
      // 10 AM - 6 PM (8h) minus 1h break = 7h = 420m / 20m = 21 slots
      assert(
        liveSlotsRes.status === 200 &&
          liveSlotsRes.data.slotDurationMinutes === 20 &&
          liveSlotsRes.data.slots.length === 21,
        'Approved doctor goes live immediately with auto-generated 20-min slots',
        `slots=${liveSlotsRes.data?.slots?.length}`
      );
    }
  } catch (err) {
    console.error('Test runner error:', err);
    failed++;
  } finally {
    if (hadLocalDb && backupLocalDb !== null) {
      fs.writeFileSync(localDbPath, backupLocalDb, 'utf8');
    } else if (fs.existsSync(localDbPath)) {
      fs.unlinkSync(localDbPath);
    }

    console.log('\n------------------------------------------------------');
    console.log(`TOTAL PASSED: ${passed} | TOTAL FAILED: ${failed}`);
    console.log('------------------------------------------------------\n');
    process.exit(failed > 0 ? 1 : 0);
  }
}

runTests();
