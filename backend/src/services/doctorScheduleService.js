const IST_TIMEZONE = 'Asia/Kolkata';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKDAYS_UTC_ORDER = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_NAME_ALIASES = {
  mon: 'Mon',
  monday: 'Mon',
  tue: 'Tue',
  tues: 'Tue',
  tuesday: 'Tue',
  wed: 'Wed',
  wednesday: 'Wed',
  thu: 'Thu',
  thur: 'Thu',
  thurs: 'Thu',
  thursday: 'Thu',
  fri: 'Fri',
  friday: 'Fri',
  sat: 'Sat',
  saturday: 'Sat',
  sun: 'Sun',
  sunday: 'Sun'
};

const DEFAULT_SLOT_DURATION_MINUTES = 15;
const MIN_SLOT_DURATION_MINUTES = 5;
const MAX_SLOT_DURATION_MINUTES = 120;
const DEFAULT_WORKING_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEFAULT_WEEKLY_OFF_DAYS = ['Sun'];
const DEFAULT_OPENING_TIME = '09:00';
const DEFAULT_CLOSING_TIME = '20:00';
const DEFAULT_BREAKS = [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }];

const ACTIVE_APPT_STATUSES = ['Pending', 'Confirmed', 'Upcoming', 'In Consultation'];

const isValidDateStr = (dateStr) => {
  if (typeof dateStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
    return false;
  }
  const [y, m, d] = dateStr.trim().split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
};

const getIstNowParts = (now = new Date()) => {
  const safeNow = now instanceof Date && !isNaN(now.getTime()) ? now : new Date();
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  const parts = {};
  for (const part of formatter.formatToParts(safeNow)) {
    parts[part.type] = part.value;
  }
  const hour = Number(parts.hour === '24' ? '0' : parts.hour || 0);
  const minute = Number(parts.minute || 0);
  const dateStr = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    dateStr,
    hour,
    minute,
    minutesOfDay: hour * 60 + minute
  };
};

const getIstTodayStr = (now = new Date()) => getIstNowParts(now).dateStr;

const addDaysToDateStr = (dateStr, days) => {
  if (!isValidDateStr(dateStr)) return getIstTodayStr();
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + Number(days || 0)));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
};

const getDayAbbrev = (dateStr) => {
  if (!isValidDateStr(dateStr)) return null;
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (isNaN(d.getTime())) return null;
  return WEEKDAYS_UTC_ORDER[d.getUTCDay()];
};

const normalizeDayName = (raw) => {
  if (typeof raw !== 'string') return null;
  return DAY_NAME_ALIASES[raw.trim().toLowerCase()] || null;
};

const parseTimeToMinutes = (raw) => {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, ' ');
  const m12 = cleaned.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/);
  if (m12) {
    let hour = Number(m12[1]);
    const minute = Number(m12[2]);
    const meridiem = m12[3];
    if (hour < 1 || hour > 12 || minute < 0 || minute > 59) return null;
    if (meridiem === 'AM') {
      if (hour === 12) hour = 0;
    } else if (hour !== 12) {
      hour += 12;
    }
    return hour * 60 + minute;
  }

  const m24 = cleaned.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const hour = Number(m24[1]);
    const minute = Number(m24[2]);
    if (hour === 24 && minute === 0) return 1440;
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return hour * 60 + minute;
  }

  return null;
};

const minutesTo24Hour = (minutes) => {
  const safe = Math.max(0, Math.min(1440, Number(minutes) || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const minutesTo12Hour = (minutes) => {
  const safe = Math.max(0, Math.min(1439, Number(minutes) || 0));
  const h24 = Math.floor(safe / 60);
  const m = safe % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${meridiem}`;
};

const formatSlotRange = (startMinutes, endMinutes) =>
  `${minutesTo12Hour(startMinutes)} – ${minutesTo12Hour(endMinutes)}`;

const extractSlotStartMinutes = (slotTimeStr) => {
  if (typeof slotTimeStr !== 'string') return null;
  const startPart = slotTimeStr.split(/\s*[–—-]\s*/)[0];
  return parseTimeToMinutes(startPart);
};

const extractSlotEndMinutes = (slotTimeStr, fallbackDuration = DEFAULT_SLOT_DURATION_MINUTES) => {
  if (typeof slotTimeStr !== 'string') return null;
  const parts = slotTimeStr.split(/\s*[–—-]\s*/);
  if (parts.length >= 2) {
    const parsedEnd = parseTimeToMinutes(parts[1]);
    if (parsedEnd !== null) return parsedEnd;
  }
  const start = parseTimeToMinutes(parts[0]);
  return start !== null ? start + fallbackDuration : null;
};

const normalizeSlotKey = (timeStr) => {
  const trimmed = String(timeStr || '').trim();
  const parts = trimmed.split(/\s*[–—-]\s*/);
  if (parts.length >= 2) {
    const s = parseTimeToMinutes(parts[0]);
    const e = parseTimeToMinutes(parts[1]);
    if (s !== null && e !== null) {
      return `range:${s}-${e}`;
    }
  } else {
    const s = parseTimeToMinutes(parts[0]);
    if (s !== null) {
      return `start:${s}`;
    }
  }
  return `raw:${trimmed.toLowerCase().replace(/\s+/g, ' ')}`;
};

const doesBreakOverlapRange = (brk, startMin, endMin) =>
  brk.startMinutes < endMin && brk.endMinutes > startMin;

const generateDailyRawSlots = (dayConfig, slotDurationMinutes = DEFAULT_SLOT_DURATION_MINUTES) => {
  if (!dayConfig || dayConfig.enabled === false) {
    return { slots: [], breaks: [] };
  }

  const duration = Number(slotDurationMinutes) || DEFAULT_SLOT_DURATION_MINUTES;
  const openMins = parseTimeToMinutes(dayConfig.openingTime);
  const closeMins = parseTimeToMinutes(dayConfig.closingTime);

  if (openMins === null || closeMins === null || openMins >= closeMins || closeMins - openMins < duration) {
    return { slots: [], breaks: [] };
  }

  const normalizedBreaks = (Array.isArray(dayConfig.breaks) ? dayConfig.breaks : [])
    .map((b) => {
      const startMinutes = parseTimeToMinutes(b?.startTime);
      const endMinutes = parseTimeToMinutes(b?.endTime);
      if (startMinutes === null || endMinutes === null || startMinutes >= endMinutes) return null;
      return {
        startMinutes,
        endMinutes,
        startTime: minutesTo12Hour(startMinutes),
        endTime: minutesTo12Hour(endMinutes),
        start24: minutesTo24Hour(startMinutes),
        end24: minutesTo24Hour(endMinutes),
        label: String(b?.label || 'Break').trim() || 'Break'
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const slots = [];
  let cursor = openMins;

  while (cursor + duration <= closeMins) {
    const candidateEnd = cursor + duration;
    const blockingBreak = normalizedBreaks.find((b) => doesBreakOverlapRange(b, cursor, candidateEnd));
    if (blockingBreak) {
      cursor = Math.max(cursor + duration, blockingBreak.endMinutes);
      continue;
    }

    slots.push({
      time: formatSlotRange(cursor, candidateEnd),
      startTime: minutesTo12Hour(cursor),
      endTime: minutesTo12Hour(candidateEnd),
      start24: minutesTo24Hour(cursor),
      end24: minutesTo24Hour(candidateEnd),
      startMinutes: cursor,
      endMinutes: candidateEnd
    });
    cursor = candidateEnd;
  }

  return { slots, breaks: normalizedBreaks };
};

const validateSingleDayConfig = (rawDay, fallbackOpen, fallbackClose, fallbackBreaks, slotDurationMinutes, dayLabel) => {
  const enabled = rawDay?.enabled !== false;
  const openRaw = rawDay?.openingTime ?? fallbackOpen ?? DEFAULT_OPENING_TIME;
  const closeRaw = rawDay?.closingTime ?? fallbackClose ?? DEFAULT_CLOSING_TIME;
  const breaksRaw = Array.isArray(rawDay?.breaks)
    ? rawDay.breaks
    : Array.isArray(fallbackBreaks)
      ? fallbackBreaks
      : [];

  const openMins = parseTimeToMinutes(String(openRaw));
  const closeMins = parseTimeToMinutes(String(closeRaw));
  if (openMins === null) {
    return { error: `Invalid clinic opening time for ${dayLabel}.` };
  }
  if (closeMins === null) {
    return { error: `Invalid clinic closing time for ${dayLabel}.` };
  }
  if (openMins >= closeMins) {
    return { error: `Clinic closing time must be after opening time for ${dayLabel}.` };
  }
  if (closeMins - openMins < slotDurationMinutes) {
    return {
      error: `Clinic hours for ${dayLabel} must be at least ${slotDurationMinutes} minutes long.`
    };
  }

  const parsedBreaks = [];
  for (let i = 0; i < breaksRaw.length; i += 1) {
    const brk = breaksRaw[i];
    if (!brk || (!brk.startTime && !brk.endTime)) continue;
    const bStart = parseTimeToMinutes(String(brk.startTime || ''));
    const bEnd = parseTimeToMinutes(String(brk.endTime || ''));
    if (bStart === null || bEnd === null) {
      return { error: `Break #${i + 1} for ${dayLabel} has an invalid start or end time.` };
    }
    if (bStart >= bEnd) {
      return { error: `Break #${i + 1} end time must be after start time for ${dayLabel}.` };
    }
    if (bStart < openMins || bEnd > closeMins) {
      return {
        error: `Break #${i + 1} for ${dayLabel} must fall within clinic hours (${minutesTo12Hour(openMins)} – ${minutesTo12Hour(closeMins)}).`
      };
    }
    parsedBreaks.push({
      startMinutes: bStart,
      endMinutes: bEnd,
      startTime: minutesTo24Hour(bStart),
      endTime: minutesTo24Hour(bEnd),
      label: String(brk.label || 'Break').trim().slice(0, 60) || 'Break'
    });
  }

  parsedBreaks.sort((a, b) => a.startMinutes - b.startMinutes);
  for (let i = 1; i < parsedBreaks.length; i += 1) {
    if (parsedBreaks[i].startMinutes < parsedBreaks[i - 1].endMinutes) {
      return { error: `Break periods cannot overlap for ${dayLabel}.` };
    }
  }

  const normalizedDay = {
    enabled,
    openingTime: minutesTo24Hour(openMins),
    closingTime: minutesTo24Hour(closeMins),
    breaks: parsedBreaks.map(({ startTime, endTime, label }) => ({ startTime, endTime, label }))
  };

  if (enabled) {
    const generated = generateDailyRawSlots(normalizedDay, slotDurationMinutes);
    if (generated.slots.length === 0) {
      return {
        error: `Clinic hours and breaks for ${dayLabel} leave zero ${slotDurationMinutes}-minute slots available.`
      };
    }
  }

  return { dayConfig: normalizedDay };
};

const normalizeBlockedDates = (rawBlockedDates, rawReasons = {}) => {
  const map = new Map();
  if (rawReasons && typeof rawReasons === 'object' && !Array.isArray(rawReasons)) {
    for (const [k, v] of Object.entries(rawReasons)) {
      if (isValidDateStr(k)) {
        map.set(k.trim(), String(v || '').trim().slice(0, 140));
      }
    }
  }

  if (Array.isArray(rawBlockedDates)) {
    for (const item of rawBlockedDates) {
      if (typeof item === 'string') {
        const dt = item.trim();
        if (!isValidDateStr(dt)) {
          return { error: `Invalid blocked date "${item}". Use YYYY-MM-DD format.` };
        }
        if (!map.has(dt)) map.set(dt, '');
      } else if (item && typeof item === 'object') {
        const dt = String(item.date || '').trim();
        if (!isValidDateStr(dt)) {
          return { error: `Invalid blocked date "${item.date || ''}". Use YYYY-MM-DD format.` };
        }
        map.set(dt, String(item.reason || '').trim().slice(0, 140));
      } else {
        return { error: 'Invalid blockedDates entry.' };
      }
    }
  }

  const blockedDates = Array.from(map.keys()).sort();
  const blockedDateReasons = {};
  for (const dt of blockedDates) {
    const reason = map.get(dt) || '';
    if (reason) blockedDateReasons[dt] = reason;
  }

  return { blockedDates, blockedDateReasons };
};

const buildDefaultAvailabilitySchedule = (overrides = {}) => {
  const duration = Number(overrides.slotDurationMinutes) || DEFAULT_SLOT_DURATION_MINUTES;
  const workingDays =
    Array.isArray(overrides.workingDays) && overrides.workingDays.length > 0
      ? overrides.workingDays.map(normalizeDayName).filter(Boolean)
      : [...DEFAULT_WORKING_DAYS];
  const weeklyOffDays = WEEKDAYS.filter((d) => !workingDays.includes(d));
  const openingTime = minutesTo24Hour(parseTimeToMinutes(overrides.openingTime || DEFAULT_OPENING_TIME) ?? 540);
  const closingTime = minutesTo24Hour(parseTimeToMinutes(overrides.closingTime || DEFAULT_CLOSING_TIME) ?? 1200);
  const breaks = Array.isArray(overrides.breaks) ? overrides.breaks : DEFAULT_BREAKS;

  const daySchedules = {};
  for (const day of WEEKDAYS) {
    daySchedules[day] = {
      enabled: workingDays.includes(day),
      openingTime,
      closingTime,
      breaks: breaks.map((b) => ({
        startTime: minutesTo24Hour(parseTimeToMinutes(b.startTime) ?? 780),
        endTime: minutesTo24Hour(parseTimeToMinutes(b.endTime) ?? 840),
        label: String(b.label || 'Break').trim() || 'Break'
      }))
    };
  }

  return {
    timezone: IST_TIMEZONE,
    slotDurationMinutes: duration,
    workingDays,
    weeklyOffDays,
    openingTime,
    closingTime,
    breaks: daySchedules[workingDays[0] || 'Mon'].breaks,
    useCustomWeekdaySchedules: false,
    daySchedules
  };
};

const validateAndNormalizeAvailabilitySchedule = (inputSchedule = {}, existingSchedule = null, extraOptions = {}) => {
  const base = existingSchedule && typeof existingSchedule === 'object'
    ? existingSchedule
    : buildDefaultAvailabilitySchedule();

  const durationRaw =
    inputSchedule.slotDurationMinutes ??
    extraOptions.slotDurationMinutes ??
    base.slotDurationMinutes ??
    DEFAULT_SLOT_DURATION_MINUTES;
  const slotDurationMinutes = Number(durationRaw);
  if (!Number.isInteger(slotDurationMinutes) || slotDurationMinutes < MIN_SLOT_DURATION_MINUTES || slotDurationMinutes > MAX_SLOT_DURATION_MINUTES) {
    return {
      error: `Appointment slot duration must be a whole number between ${MIN_SLOT_DURATION_MINUTES} and ${MAX_SLOT_DURATION_MINUTES} minutes.`
    };
  }

  const useCustomWeekdaySchedules =
    typeof inputSchedule.useCustomWeekdaySchedules === 'boolean'
      ? inputSchedule.useCustomWeekdaySchedules
      : Boolean(base.useCustomWeekdaySchedules);

  const hasWorkingInput = Array.isArray(inputSchedule.workingDays);
  const hasOffInput = Array.isArray(inputSchedule.weeklyOffDays);

  let workingDays = [];
  let weeklyOffDays = [];

  if (hasWorkingInput) {
    for (const raw of inputSchedule.workingDays) {
      const norm = normalizeDayName(raw);
      if (!norm) return { error: `Invalid working day "${raw}". Expected Mon–Sun.` };
      if (!workingDays.includes(norm)) workingDays.push(norm);
    }
  }
  if (hasOffInput) {
    for (const raw of inputSchedule.weeklyOffDays) {
      const norm = normalizeDayName(raw);
      if (!norm) return { error: `Invalid weekly off day "${raw}". Expected Mon–Sun.` };
      if (!weeklyOffDays.includes(norm)) weeklyOffDays.push(norm);
    }
  }

  if (hasWorkingInput && hasOffInput) {
    const overlap = workingDays.filter((d) => weeklyOffDays.includes(d));
    if (overlap.length > 0) {
      return { error: `Days cannot be both working and weekly off: ${overlap.join(', ')}.` };
    }
    for (const day of WEEKDAYS) {
      if (!workingDays.includes(day) && !weeklyOffDays.includes(day)) {
        weeklyOffDays.push(day);
      }
    }
  } else if (hasWorkingInput) {
    weeklyOffDays = WEEKDAYS.filter((d) => !workingDays.includes(d));
  } else if (hasOffInput) {
    workingDays = WEEKDAYS.filter((d) => !weeklyOffDays.includes(d));
  } else {
    workingDays = Array.isArray(base.workingDays) && base.workingDays.length > 0
      ? [...base.workingDays]
      : [...DEFAULT_WORKING_DAYS];
    weeklyOffDays = WEEKDAYS.filter((d) => !workingDays.includes(d));
  }

  workingDays = WEEKDAYS.filter((d) => workingDays.includes(d));
  weeklyOffDays = WEEKDAYS.filter((d) => weeklyOffDays.includes(d));

  if (workingDays.length === 0) {
    return { error: 'Select at least one working day in your weekly schedule.' };
  }

  const globalCheck = validateSingleDayConfig(
    {
      enabled: true,
      openingTime: inputSchedule.openingTime ?? base.openingTime ?? DEFAULT_OPENING_TIME,
      closingTime: inputSchedule.closingTime ?? base.closingTime ?? DEFAULT_CLOSING_TIME,
      breaks: inputSchedule.breaks !== undefined ? inputSchedule.breaks : base.breaks
    },
    DEFAULT_OPENING_TIME,
    DEFAULT_CLOSING_TIME,
    DEFAULT_BREAKS,
    slotDurationMinutes,
    'default clinic hours'
  );
  if (globalCheck.error) {
    return { error: globalCheck.error };
  }

  const globalOpening = globalCheck.dayConfig.openingTime;
  const globalClosing = globalCheck.dayConfig.closingTime;
  const globalBreaks = globalCheck.dayConfig.breaks;

  const incomingDaySchedules = inputSchedule.daySchedules && typeof inputSchedule.daySchedules === 'object'
    ? inputSchedule.daySchedules
    : {};
  const existingDaySchedules = base.daySchedules && typeof base.daySchedules === 'object'
    ? base.daySchedules
    : {};

  const daySchedules = {};
  for (const day of WEEKDAYS) {
    const isWorking = workingDays.includes(day);
    if (useCustomWeekdaySchedules) {
      const rawDay = incomingDaySchedules[day] || existingDaySchedules[day] || {
        enabled: isWorking,
        openingTime: globalOpening,
        closingTime: globalClosing,
        breaks: globalBreaks
      };
      // If daySchedules explicitly set enabled while workingDays was omitted, respect daySchedules[day].enabled ONLY when neither workingDays nor weeklyOffDays was sent
      const effectiveEnabled = hasWorkingInput || hasOffInput ? isWorking : rawDay.enabled !== false;
      const dayValidation = validateSingleDayConfig(
        {
          enabled: effectiveEnabled,
          openingTime: rawDay.openingTime ?? globalOpening,
          closingTime: rawDay.closingTime ?? globalClosing,
          breaks: rawDay.breaks !== undefined ? rawDay.breaks : globalBreaks
        },
        globalOpening,
        globalClosing,
        globalBreaks,
        slotDurationMinutes,
        day
      );
      if (dayValidation.error) {
        return { error: dayValidation.error };
      }
      daySchedules[day] = dayValidation.dayConfig;
    } else {
      daySchedules[day] = {
        enabled: isWorking,
        openingTime: globalOpening,
        closingTime: globalClosing,
        breaks: globalBreaks.map((b) => ({ ...b }))
      };
    }
  }

  if (useCustomWeekdaySchedules && !hasWorkingInput && !hasOffInput) {
    workingDays = WEEKDAYS.filter((d) => daySchedules[d]?.enabled !== false);
    weeklyOffDays = WEEKDAYS.filter((d) => !workingDays.includes(d));
    if (workingDays.length === 0) {
      return { error: 'Select at least one working day in your weekly schedule.' };
    }
  }

  const rawBlocked = extraOptions.blockedDates !== undefined
    ? extraOptions.blockedDates
    : inputSchedule.blockedDates;
  const rawReasons = extraOptions.blockedDateReasons !== undefined
    ? extraOptions.blockedDateReasons
    : inputSchedule.blockedDateReasons ?? base.blockedDateReasons;

  let blockedDates = Array.isArray(extraOptions.existingBlockedDates) ? [...extraOptions.existingBlockedDates] : [];
  let blockedDateReasons = base.blockedDateReasons && typeof base.blockedDateReasons === 'object'
    ? { ...base.blockedDateReasons }
    : {};

  if (rawBlocked !== undefined) {
    const blockedCheck = normalizeBlockedDates(rawBlocked, rawReasons);
    if (blockedCheck.error) return { error: blockedCheck.error };
    blockedDates = blockedCheck.blockedDates;
    blockedDateReasons = blockedCheck.blockedDateReasons;
  }

  const schedule = {
    timezone: IST_TIMEZONE,
    slotDurationMinutes,
    workingDays,
    weeklyOffDays,
    openingTime: globalOpening,
    closingTime: globalClosing,
    breaks: globalBreaks,
    useCustomWeekdaySchedules,
    daySchedules,
    blockedDateReasons
  };

  return { schedule, blockedDates, blockedDateReasons };
};

const deriveLegacySummaryFields = (schedule) => {
  const firstWorkingDay = schedule.workingDays[0] || 'Mon';
  const refDay = schedule.daySchedules?.[firstWorkingDay] || {
    enabled: true,
    openingTime: schedule.openingTime,
    closingTime: schedule.closingTime,
    breaks: schedule.breaks
  };
  const { slots, breaks } = generateDailyRawSlots(refDay, schedule.slotDurationMinutes);
  const daysSummary = schedule.workingDays.join(', ');
  const breakSummary =
    breaks.length > 0
      ? ` • Break: ${breaks.map((b) => `${b.startTime}–${b.endTime}`).join(', ')}`
      : '';
  const hoursSummary = schedule.useCustomWeekdaySchedules
    ? 'Custom weekday hours'
    : `${minutesTo12Hour(parseTimeToMinutes(schedule.openingTime) ?? 540)} – ${minutesTo12Hour(parseTimeToMinutes(schedule.closingTime) ?? 1200)}`;

  return {
    availableDays: [...schedule.workingDays],
    availableSlots: slots.map((s) => s.time),
    slotDurationMinutes: schedule.slotDurationMinutes,
    availabilityText: `${daysSummary} • ${hoursSummary} (${schedule.slotDurationMinutes} min slots${breakSummary})`
  };
};

const buildDoctorAvailabilityForDate = ({
  doctorUser,
  dateStr,
  existingAppts = [],
  now = new Date(),
  includeAppointmentDetails = false
}) => {
  const prof = doctorUser?.professionalDetails || {};
  const istNow = getIstNowParts(now);
  const dayName = getDayAbbrev(dateStr);
  const blockedDates = Array.isArray(prof.blockedDates)
    ? prof.blockedDates
    : Array.isArray(doctorUser?.blockedDates)
      ? doctorUser.blockedDates
      : [];
  const hasStructuredSchedule =
    Boolean(prof.availabilitySchedule && typeof prof.availabilitySchedule === 'object' && prof.availabilitySchedule.openingTime);

  const schedule = hasStructuredSchedule
    ? validateAndNormalizeAvailabilitySchedule(prof.availabilitySchedule, prof.availabilitySchedule).schedule ||
      buildDefaultAvailabilitySchedule()
    : null;

  const blockedReasons = schedule?.blockedDateReasons || prof.availabilitySchedule?.blockedDateReasons || {};
  const isBlockedDate = blockedDates.includes(dateStr);
  const blockedReason = isBlockedDate ? blockedReasons[dateStr] || 'Doctor unavailable on this date' : '';

  const slotDurationMinutes = Number(
    schedule?.slotDurationMinutes || prof.slotDurationMinutes || DEFAULT_SLOT_DURATION_MINUTES
  );
  const workingDays = schedule
    ? schedule.workingDays
    : Array.isArray(prof.availableDays) && prof.availableDays.length > 0
      ? prof.availableDays.map(normalizeDayName).filter(Boolean)
      : [...DEFAULT_WORKING_DAYS];
  const weeklyOffDays = WEEKDAYS.filter((d) => !workingDays.includes(d));

  const isWeeklyOff = Boolean(dayName && !workingDays.includes(dayName));
  const isDatePast = dateStr < istNow.dateStr;
  const isToday = dateStr === istNow.dateStr;
  const scheduleOpen = Boolean(dayName && !isWeeklyOff && !isBlockedDate);
  const dayAvailable = Boolean(scheduleOpen && !isDatePast);

  // Build active + completed lookup maps from appointments
  const activeByKey = new Map();
  const completedByKey = new Map();

  for (const appt of existingAppts) {
    if (String(appt.date || '') !== String(dateStr)) continue;
    const keyRange = normalizeSlotKey(appt.time);
    const startMins = extractSlotStartMinutes(appt.time);
    const keyStart = startMins !== null ? `start:${startMins}` : null;

    if (ACTIVE_APPT_STATUSES.includes(appt.status) && appt.activeSlot !== false) {
      if (!activeByKey.has(keyRange)) activeByKey.set(keyRange, appt);
      if (keyStart && !activeByKey.has(keyStart)) activeByKey.set(keyStart, appt);
    } else if (appt.status === 'Completed') {
      if (!completedByKey.has(keyRange)) completedByKey.set(keyRange, appt);
      if (keyStart && !completedByKey.has(keyStart)) completedByKey.set(keyStart, appt);
    }
  }

  let dayConfig = null;
  let rawSlots = [];
  let breaks = [];

  if (schedule) {
    const perDay = schedule.daySchedules?.[dayName] || {
      enabled: !isWeeklyOff,
      openingTime: schedule.openingTime,
      closingTime: schedule.closingTime,
      breaks: schedule.breaks
    };
    dayConfig = {
      ...perDay,
      enabled: !isWeeklyOff && !isBlockedDate
    };
    if (scheduleOpen) {
      const generated = generateDailyRawSlots(dayConfig, slotDurationMinutes);
      rawSlots = generated.slots;
      breaks = generated.breaks;
    } else if (!isWeeklyOff) {
      // Blocked date: still expose breaks for informational reference on dashboard, 0 bookable slots
      const generatedInfo = generateDailyRawSlots({ ...perDay, enabled: true }, slotDurationMinutes);
      breaks = generatedInfo.breaks;
    }
  } else {
    // Legacy custom slot strings compatibility
    const configuredSlots =
      Array.isArray(prof.availableSlots) && prof.availableSlots.length > 0 ? prof.availableSlots : [];
    if (scheduleOpen) {
      rawSlots = configuredSlots.map((rawTime) => {
        const startMins = extractSlotStartMinutes(rawTime);
        const endMins = extractSlotEndMinutes(rawTime, slotDurationMinutes);
        return {
          time: String(rawTime).trim(),
          startTime: startMins !== null ? minutesTo12Hour(startMins) : String(rawTime).trim(),
          endTime: endMins !== null ? minutesTo12Hour(endMins) : '',
          start24: startMins !== null ? minutesTo24Hour(startMins) : '',
          end24: endMins !== null ? minutesTo24Hour(endMins) : '',
          startMinutes: startMins,
          endMinutes: endMins
        };
      });
    }
  }

  const matchedApptIds = new Set();
  const slots = rawSlots.map((slot) => {
    const rangeKey = normalizeSlotKey(slot.time);
    const startKey = slot.startMinutes !== null ? `start:${slot.startMinutes}` : null;
    const activeAppt = activeByKey.get(rangeKey) || (startKey ? activeByKey.get(startKey) : null) || null;
    const completedAppt =
      !activeAppt ? completedByKey.get(rangeKey) || (startKey ? completedByKey.get(startKey) : null) || null : null;

    if (activeAppt) matchedApptIds.add(String(activeAppt._id || activeAppt.id));
    if (completedAppt) matchedApptIds.add(String(completedAppt._id || completedAppt.id));

    const slotPassed =
      isDatePast ||
      (isToday && slot.startMinutes !== null && slot.startMinutes <= istNow.minutesOfDay);

    let status = 'available';
    if (activeAppt) status = 'booked';
    else if (completedAppt) status = 'completed';
    else if (slotPassed) status = 'past';

    const available = dayAvailable && status === 'available';

    const baseSlot = {
      time: slot.time,
      startTime: slot.startTime,
      endTime: slot.endTime,
      available,
      status,
      isBooked: status === 'booked',
      isCompleted: status === 'completed',
      isPast: slotPassed
    };

    if (includeAppointmentDetails && (activeAppt || completedAppt)) {
      const targetAppt = activeAppt || completedAppt;
      baseSlot.appointment = {
        id: String(targetAppt._id || targetAppt.id),
        status: targetAppt.status,
        patientName: targetAppt.patientName || 'Patient',
        consultationType: targetAppt.consultationType || 'In-Person',
        reason: targetAppt.reason || targetAppt.notes || ''
      };
    }

    return baseSlot;
  });

  // Preserve confirmed/active/completed appointments that now fall outside updated hours, breaks, or blocked/off days
  const preservedAppointments = existingAppts
    .filter((appt) => {
      if (String(appt.date || '') !== String(dateStr)) return false;
      const isActiveOrCompleted =
        (ACTIVE_APPT_STATUSES.includes(appt.status) && appt.activeSlot !== false) || appt.status === 'Completed';
      if (!isActiveOrCompleted) return false;
      return !matchedApptIds.has(String(appt._id || appt.id));
    })
    .map((appt) => {
      if (!includeAppointmentDetails) {
        return {
          time: appt.time,
          status: appt.status === 'Completed' ? 'completed' : 'booked',
          preservedOutsideSchedule: true
        };
      }
      return {
        id: String(appt._id || appt.id),
        date: appt.date,
        time: appt.time,
        status: appt.status,
        patientName: appt.patientName || 'Patient',
        consultationType: appt.consultationType || 'In-Person',
        reason: appt.reason || appt.notes || '',
        preservedOutsideSchedule: true
      };
    });

  return {
    date: dateStr,
    dayName,
    timezone: IST_TIMEZONE,
    istToday: istNow.dateStr,
    dayAvailable,
    scheduleOpen,
    isWeeklyOff,
    isBlockedDate,
    blockedReason,
    isDatePast,
    slotDurationMinutes,
    openingTime: dayConfig?.openingTime ? minutesTo12Hour(parseTimeToMinutes(dayConfig.openingTime) ?? 540) : '',
    closingTime: dayConfig?.closingTime ? minutesTo12Hour(parseTimeToMinutes(dayConfig.closingTime) ?? 1200) : '',
    workingDays,
    weeklyOffDays,
    breaks: breaks.map((b) => ({
      startTime: b.startTime,
      endTime: b.endTime,
      label: b.label
    })),
    slots,
    preservedAppointments,
    summary: {
      totalGenerated: slots.length,
      available: slots.filter((s) => s.available).length,
      booked: slots.filter((s) => s.status === 'booked').length + preservedAppointments.filter((a) => a.status !== 'Completed' && a.status !== 'completed').length,
      completed: slots.filter((s) => s.status === 'completed').length + preservedAppointments.filter((a) => a.status === 'Completed' || a.status === 'completed').length,
      past: slots.filter((s) => s.status === 'past').length,
      preservedOutsideSchedule: preservedAppointments.length
    }
  };
};

const findMatchingSlot = (slots = [], requestedTime = '') => {
  const reqTrimmed = String(requestedTime || '').trim();
  const reqRangeKey = normalizeSlotKey(reqTrimmed);
  const reqStartMins = extractSlotStartMinutes(reqTrimmed);
  const reqStartKey = reqStartMins !== null ? `start:${reqStartMins}` : null;

  return (
    slots.find((s) => String(s.time).trim().toLowerCase() === reqTrimmed.toLowerCase()) ||
    slots.find((s) => normalizeSlotKey(s.time) === reqRangeKey) ||
    (reqStartKey ? slots.find((s) => {
      const sMins = extractSlotStartMinutes(s.time);
      return sMins !== null && `start:${sMins}` === reqStartKey;
    }) : null) ||
    null
  );
};

module.exports = {
  IST_TIMEZONE,
  WEEKDAYS,
  DEFAULT_SLOT_DURATION_MINUTES,
  DEFAULT_WORKING_DAYS,
  DEFAULT_WEEKLY_OFF_DAYS,
  DEFAULT_OPENING_TIME,
  DEFAULT_CLOSING_TIME,
  DEFAULT_BREAKS,
  ACTIVE_APPT_STATUSES,
  isValidDateStr,
  getIstNowParts,
  getIstTodayStr,
  addDaysToDateStr,
  getDayAbbrev,
  normalizeDayName,
  parseTimeToMinutes,
  minutesTo24Hour,
  minutesTo12Hour,
  formatSlotRange,
  extractSlotStartMinutes,
  extractSlotEndMinutes,
  normalizeSlotKey,
  generateDailyRawSlots,
  normalizeBlockedDates,
  buildDefaultAvailabilitySchedule,
  validateAndNormalizeAvailabilitySchedule,
  deriveLegacySummaryFields,
  buildDoctorAvailabilityForDate,
  findMatchingSlot
};
