export type WeekdayAbbrev = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export const ALL_WEEKDAYS: WeekdayAbbrev[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DEFAULT_WORKING_DAYS: WeekdayAbbrev[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DEFAULT_WEEKLY_OFF_DAYS: WeekdayAbbrev[] = ['Sun'];
export const IST_TIMEZONE = 'Asia/Kolkata';

export interface BreakPeriod {
  startTime: string;
  endTime: string;
  label?: string;
}

export interface DayScheduleConfig {
  enabled: boolean;
  openingTime: string;
  closingTime: string;
  breaks: BreakPeriod[];
}

export interface AvailabilitySchedule {
  timezone: string;
  slotDurationMinutes: number;
  workingDays: WeekdayAbbrev[];
  weeklyOffDays: WeekdayAbbrev[];
  openingTime: string;
  closingTime: string;
  breaks: BreakPeriod[];
  useCustomWeekdaySchedules: boolean;
  daySchedules: Record<WeekdayAbbrev, DayScheduleConfig>;
  blockedDateReasons?: Record<string, string>;
}

export interface RawGeneratedSlot {
  time: string;
  startTime: string;
  endTime: string;
  start24: string;
  end24: string;
  startMinutes: number;
  endMinutes: number;
}

export const getIstTodayStr = (now: Date = new Date()): string => {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(now)) {
    parts[part.type] = part.value;
  }
  return `${parts.year}-${parts.month}-${parts.day}`;
};

export const parseTimeToMinutes = (raw?: string): number | null => {
  if (!raw || typeof raw !== 'string') return null;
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

export const minutesTo24Hour = (minutes: number): string => {
  const safe = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

export const minutesTo12Hour = (minutes: number): string => {
  const safe = Math.max(0, Math.min(1439, Math.round(minutes)));
  const h24 = Math.floor(safe / 60);
  const m = safe % 60;
  const meridiem = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${meridiem}`;
};

export const format12HourLabel = (time24Or12?: string): string => {
  const mins = parseTimeToMinutes(time24Or12);
  return mins !== null ? minutesTo12Hour(mins) : String(time24Or12 || '');
};

export const formatSlotRange = (startMinutes: number, endMinutes: number): string =>
  `${minutesTo12Hour(startMinutes)} – ${minutesTo12Hour(endMinutes)}`;

export const createDefaultAvailabilitySchedule = (overrides?: {
  workingDays?: WeekdayAbbrev[];
  slotDurationMinutes?: number;
  openingTime?: string;
  closingTime?: string;
  breaks?: BreakPeriod[];
}): AvailabilitySchedule => {
  const workingDays: WeekdayAbbrev[] =
    overrides?.workingDays && overrides.workingDays.length > 0
      ? [...overrides.workingDays]
      : [...DEFAULT_WORKING_DAYS];
  const weeklyOffDays = ALL_WEEKDAYS.filter((d) => !workingDays.includes(d));
  const openingTime = overrides?.openingTime || '09:00';
  const closingTime = overrides?.closingTime || '20:00';
  const breaks: BreakPeriod[] = (overrides?.breaks || [{ startTime: '13:00', endTime: '14:00', label: 'Lunch Break' }]).map(
    (b) => ({ ...b })
  );
  const daySchedules = {} as Record<WeekdayAbbrev, DayScheduleConfig>;
  for (const day of ALL_WEEKDAYS) {
    daySchedules[day] = {
      enabled: workingDays.includes(day),
      openingTime,
      closingTime,
      breaks: breaks.map((b) => ({ ...b }))
    };
  }
  return {
    timezone: IST_TIMEZONE,
    slotDurationMinutes: overrides?.slotDurationMinutes || 15,
    workingDays,
    weeklyOffDays,
    openingTime,
    closingTime,
    breaks,
    useCustomWeekdaySchedules: false,
    daySchedules,
    blockedDateReasons: {}
  };
};

export const hydrateScheduleFromProfile = (profile?: any): AvailabilitySchedule => {
  const existing = profile?.availabilitySchedule;
  if (existing && typeof existing === 'object' && existing.openingTime) {
    const workingDays: WeekdayAbbrev[] =
      Array.isArray(existing.workingDays) && existing.workingDays.length > 0
        ? existing.workingDays
        : DEFAULT_WORKING_DAYS;
    const base = createDefaultAvailabilitySchedule({
      workingDays,
      slotDurationMinutes: Number(existing.slotDurationMinutes || profile?.slotDurationMinutes) || 15,
      openingTime: existing.openingTime,
      closingTime: existing.closingTime,
      breaks: Array.isArray(existing.breaks) ? existing.breaks : []
    });
    const mergedDaySchedules = { ...base.daySchedules };
    for (const day of ALL_WEEKDAYS) {
      const ds = existing.daySchedules?.[day];
      if (ds) {
        mergedDaySchedules[day] = {
          enabled: workingDays.includes(day) ? ds.enabled !== false : false,
          openingTime: ds.openingTime || base.openingTime,
          closingTime: ds.closingTime || base.closingTime,
          breaks: Array.isArray(ds.breaks) ? ds.breaks.map((b: BreakPeriod) => ({ ...b })) : base.breaks.map((b) => ({ ...b }))
        };
      }
    }
    return {
      ...base,
      useCustomWeekdaySchedules: Boolean(existing.useCustomWeekdaySchedules),
      daySchedules: mergedDaySchedules,
      blockedDateReasons: existing.blockedDateReasons && typeof existing.blockedDateReasons === 'object'
        ? { ...existing.blockedDateReasons }
        : {}
    };
  }

  const workingDays: WeekdayAbbrev[] =
    Array.isArray(profile?.availableDays) && profile.availableDays.length > 0
      ? (profile.availableDays as WeekdayAbbrev[])
      : [...DEFAULT_WORKING_DAYS];

  return createDefaultAvailabilitySchedule({
    workingDays,
    slotDurationMinutes: Number(profile?.slotDurationMinutes) || 15
  });
};

export const generateDailyRawSlots = (
  dayConfig: DayScheduleConfig,
  slotDurationMinutes = 15
): RawGeneratedSlot[] => {
  if (!dayConfig.enabled) return [];
  const duration = Number(slotDurationMinutes) || 15;
  const openMins = parseTimeToMinutes(dayConfig.openingTime);
  const closeMins = parseTimeToMinutes(dayConfig.closingTime);
  if (openMins === null || closeMins === null || openMins >= closeMins || closeMins - openMins < duration) {
    return [];
  }

  const breaks = (dayConfig.breaks || [])
    .map((b) => ({
      startMinutes: parseTimeToMinutes(b.startTime),
      endMinutes: parseTimeToMinutes(b.endTime)
    }))
    .filter((b): b is { startMinutes: number; endMinutes: number } =>
      b.startMinutes !== null && b.endMinutes !== null && b.startMinutes < b.endMinutes
    )
    .sort((a, b) => a.startMinutes - b.startMinutes);

  const slots: RawGeneratedSlot[] = [];
  let cursor = openMins;
  while (cursor + duration <= closeMins) {
    const end = cursor + duration;
    const blockingBreak = breaks.find((b) => b.startMinutes < end && b.endMinutes > cursor);
    if (blockingBreak) {
      cursor = Math.max(end, blockingBreak.endMinutes);
      continue;
    }
    slots.push({
      time: formatSlotRange(cursor, end),
      startTime: minutesTo12Hour(cursor),
      endTime: minutesTo12Hour(end),
      start24: minutesTo24Hour(cursor),
      end24: minutesTo24Hour(end),
      startMinutes: cursor,
      endMinutes: end
    });
    cursor = end;
  }

  return slots;
};

const validateSingleDay = (
  cfg: { enabled: boolean; openingTime: string; closingTime: string; breaks: BreakPeriod[] },
  slotDuration: number,
  label: string
): string | null => {
  const openMins = parseTimeToMinutes(cfg.openingTime);
  const closeMins = parseTimeToMinutes(cfg.closingTime);
  if (openMins === null || closeMins === null) {
    return `Enter valid opening and closing times for ${label}.`;
  }
  if (openMins >= closeMins) {
    return `Closing time must be after opening time for ${label}.`;
  }
  if (closeMins - openMins < slotDuration) {
    return `Clinic hours for ${label} must allow at least one ${slotDuration}-minute slot.`;
  }

  const sortedBreaks: { startMinutes: number; endMinutes: number }[] = [];
  for (let i = 0; i < (cfg.breaks || []).length; i += 1) {
    const brk = cfg.breaks[i];
    const bStart = parseTimeToMinutes(brk.startTime);
    const bEnd = parseTimeToMinutes(brk.endTime);
    if (bStart === null || bEnd === null) {
      return `Break #${i + 1} for ${label} requires valid start and end times.`;
    }
    if (bStart >= bEnd) {
      return `Break #${i + 1} end time must be after start time for ${label}.`;
    }
    if (bStart < openMins || bEnd > closeMins) {
      return `Break #${i + 1} for ${label} must fall inside clinic hours.`;
    }
    sortedBreaks.push({ startMinutes: bStart, endMinutes: bEnd });
  }

  sortedBreaks.sort((a, b) => a.startMinutes - b.startMinutes);
  for (let i = 1; i < sortedBreaks.length; i += 1) {
    if (sortedBreaks[i].startMinutes < sortedBreaks[i - 1].endMinutes) {
      return `Break periods cannot overlap for ${label}.`;
    }
  }

  if (cfg.enabled) {
    const generated = generateDailyRawSlots(cfg, slotDuration);
    if (generated.length === 0) {
      return `Clinic hours and breaks for ${label} leave 0 available slots.`;
    }
  }
  return null;
};

export const validateAvailabilityScheduleClient = (schedule: AvailabilitySchedule): string | null => {
  if (!schedule.workingDays || schedule.workingDays.length === 0) {
    return 'Select at least one working day.';
  }
  const duration = Number(schedule.slotDurationMinutes) || 15;
  if (duration < 5 || duration > 120) {
    return 'Appointment duration must be between 5 and 120 minutes.';
  }
  if (schedule.useCustomWeekdaySchedules) {
    for (const day of schedule.workingDays) {
      const cfg = schedule.daySchedules?.[day] || {
        enabled: true,
        openingTime: schedule.openingTime,
        closingTime: schedule.closingTime,
        breaks: schedule.breaks
      };
      const err = validateSingleDay({ ...cfg, enabled: true }, duration, day);
      if (err) return err;
    }
  } else {
    const err = validateSingleDay(
      {
        enabled: true,
        openingTime: schedule.openingTime,
        closingTime: schedule.closingTime,
        breaks: schedule.breaks
      },
      duration,
      'clinic hours'
    );
    if (err) return err;
  }
  return null;
};
