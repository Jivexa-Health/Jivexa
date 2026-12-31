import React, { useMemo, useState } from 'react';
import {
  ALL_WEEKDAYS,
  AvailabilitySchedule,
  BreakPeriod,
  WeekdayAbbrev,
  format12HourLabel,
  generateDailyRawSlots,
  getIstTodayStr,
  validateAvailabilityScheduleClient
} from '../../utils/scheduleUtils';
import { Button } from '../ui/Button';
import {
  CalendarOff,
  ChevronDown,
  ChevronUp,
  Clock,
  Coffee,
  Copy,
  Globe,
  Plus,
  Sparkles,
  Trash2
} from 'lucide-react';

export interface BlockedDateItem {
  date: string;
  reason?: string;
}

export interface AvailabilityScheduleEditorProps {
  value: AvailabilitySchedule;
  onChange: (next: AvailabilitySchedule) => void;
  blockedDates?: BlockedDateItem[];
  onBlockedDatesChange?: (next: BlockedDateItem[]) => void;
  showBlockedDates?: boolean;
  compact?: boolean;
  validationError?: string;
}

const DURATION_OPTIONS = [
  { value: 10, label: '10 minutes' },
  { value: 15, label: '15 minutes (Default)' },
  { value: 20, label: '20 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 45, label: '45 minutes' },
  { value: 60, label: '60 minutes' }
];

export const AvailabilityScheduleEditor: React.FC<AvailabilityScheduleEditorProps> = ({
  value,
  onChange,
  blockedDates = [],
  onBlockedDatesChange,
  showBlockedDates = false,
  compact = false,
  validationError
}) => {
  const [showSlotPreview, setShowSlotPreview] = useState(false);
  const [previewDay, setPreviewDay] = useState<WeekdayAbbrev>(
    value.workingDays[0] || 'Mon'
  );
  const [blockDateInput, setBlockDateInput] = useState('');
  const [blockReasonInput, setBlockReasonInput] = useState('');
  const [blockError, setBlockError] = useState('');

  const liveError = useMemo(() => {
    return validationError || validateAvailabilityScheduleClient(value) || '';
  }, [value, validationError]);

  const activePreviewDay: WeekdayAbbrev = value.workingDays.includes(previewDay)
    ? previewDay
    : value.workingDays[0] || 'Mon';

  const previewSlots = useMemo(() => {
    const cfg = value.useCustomWeekdaySchedules
      ? value.daySchedules?.[activePreviewDay] || {
          enabled: true,
          openingTime: value.openingTime,
          closingTime: value.closingTime,
          breaks: value.breaks
        }
      : {
          enabled: value.workingDays.includes(activePreviewDay),
          openingTime: value.openingTime,
          closingTime: value.closingTime,
          breaks: value.breaks
        };
    return generateDailyRawSlots(cfg, value.slotDurationMinutes);
  }, [value, activePreviewDay]);

  const toggleDay = (day: WeekdayAbbrev) => {
    const isWorking = value.workingDays.includes(day);
    const nextWorking = isWorking
      ? value.workingDays.filter((d) => d !== day)
      : ALL_WEEKDAYS.filter((d) => d === day || value.workingDays.includes(d));
    const nextOff = ALL_WEEKDAYS.filter((d) => !nextWorking.includes(d));

    const nextDaySchedules = { ...value.daySchedules };
    nextDaySchedules[day] = {
      ...(nextDaySchedules[day] || {
        openingTime: value.openingTime,
        closingTime: value.closingTime,
        breaks: value.breaks
      }),
      enabled: !isWorking
    };

    onChange({
      ...value,
      workingDays: nextWorking,
      weeklyOffDays: nextOff,
      daySchedules: nextDaySchedules
    });
  };

  const syncAllDaysFromGlobal = (
    nextOpening: string,
    nextClosing: string,
    nextBreaks: BreakPeriod[]
  ) => {
    const nextDaySchedules = { ...value.daySchedules };
    for (const day of ALL_WEEKDAYS) {
      nextDaySchedules[day] = {
        enabled: value.workingDays.includes(day),
        openingTime: nextOpening,
        closingTime: nextClosing,
        breaks: nextBreaks.map((b) => ({ ...b }))
      };
    }
    return nextDaySchedules;
  };

  const updateGlobalHours = (field: 'openingTime' | 'closingTime', nextVal: string) => {
    const nextOpen = field === 'openingTime' ? nextVal : value.openingTime;
    const nextClose = field === 'closingTime' ? nextVal : value.closingTime;
    onChange({
      ...value,
      openingTime: nextOpen,
      closingTime: nextClose,
      daySchedules: value.useCustomWeekdaySchedules
        ? value.daySchedules
        : syncAllDaysFromGlobal(nextOpen, nextClose, value.breaks)
    });
  };

  const updateGlobalBreaks = (nextBreaks: BreakPeriod[]) => {
    onChange({
      ...value,
      breaks: nextBreaks,
      daySchedules: value.useCustomWeekdaySchedules
        ? value.daySchedules
        : syncAllDaysFromGlobal(value.openingTime, value.closingTime, nextBreaks)
    });
  };

  const addGlobalBreak = () => {
    const fallbackStart = value.breaks.length === 0 ? '13:00' : '17:00';
    const fallbackEnd = value.breaks.length === 0 ? '14:00' : '17:30';
    updateGlobalBreaks([
      ...value.breaks,
      {
        startTime: fallbackStart,
        endTime: fallbackEnd,
        label: value.breaks.length === 0 ? 'Lunch Break' : `Break ${value.breaks.length + 1}`
      }
    ]);
  };

  const updateDayConfig = (
    day: WeekdayAbbrev,
    updater: (prev: { enabled: boolean; openingTime: string; closingTime: string; breaks: BreakPeriod[] }) => {
      enabled: boolean;
      openingTime: string;
      closingTime: string;
      breaks: BreakPeriod[];
    }
  ) => {
    const current = value.daySchedules?.[day] || {
      enabled: value.workingDays.includes(day),
      openingTime: value.openingTime,
      closingTime: value.closingTime,
      breaks: value.breaks.map((b) => ({ ...b }))
    };
    onChange({
      ...value,
      daySchedules: {
        ...value.daySchedules,
        [day]: updater(current)
      }
    });
  };

  const handleAddBlockedDate = () => {
    if (!onBlockedDatesChange) return;
    setBlockError('');
    if (!blockDateInput) {
      setBlockError('Select a date to block.');
      return;
    }
    if (blockedDates.some((b) => b.date === blockDateInput)) {
      setBlockError('This date is already blocked.');
      return;
    }
    const next = [...blockedDates, { date: blockDateInput, reason: blockReasonInput.trim() }].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    onBlockedDatesChange(next);
    setBlockDateInput('');
    setBlockReasonInput('');
  };

  const handleRemoveBlockedDate = (dateStr: string) => {
    if (!onBlockedDatesChange) return;
    onBlockedDatesChange(blockedDates.filter((b) => b.date !== dateStr));
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    height: '40px',
    padding: '6px 10px',
    borderRadius: '10px',
    border: '1px solid var(--border)',
    backgroundColor: 'var(--surface)',
    color: 'var(--text-main)',
    fontSize: '0.88rem',
    fontFamily: 'var(--font-sans)',
    boxSizing: 'border-box'
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: compact ? '14px' : '18px' }}>
      {/* TOP HEADER SUMMARY + SLOT DURATION */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          padding: compact ? '12px 14px' : '14px 16px',
          borderRadius: '12px',
          backgroundColor: 'var(--primary-light)',
          border: '1px solid rgba(5, 150, 105, 0.22)'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              backgroundColor: 'var(--primary)',
              color: 'white',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}
          >
            <Sparkles size={17} />
          </div>
          <div>
            <strong style={{ fontSize: '0.9rem', color: 'var(--primary-dark)', display: 'block' }}>
              Automatic 15-Min Slot Generator
            </strong>
            <span style={{ fontSize: '0.78rem', color: 'var(--primary-dark)', opacity: 0.9, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Globe size={12} /> Asia/Kolkata (IST) • Breaks & Weekly Offs excluded automatically
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <label
            htmlFor="slot-duration-select"
            style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary-dark)', whiteSpace: 'nowrap' }}
          >
            Slot Duration:
          </label>
          <select
            id="slot-duration-select"
            value={value.slotDurationMinutes}
            onChange={(e) =>
              onChange({
                ...value,
                slotDurationMinutes: Number(e.target.value) || 15
              })
            }
            style={{
              ...inputStyle,
              height: '36px',
              width: 'auto',
              minWidth: '155px',
              fontWeight: 700,
              borderColor: 'rgba(5, 150, 105, 0.35)'
            }}
          >
            {DURATION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* WORKING DAYS & WEEKLY OFF DAYS */}
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginBottom: '8px' }}>
          <label style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Working Days & Weekly Offs
          </label>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Weekly Off:{' '}
            <strong style={{ color: value.weeklyOffDays.length > 0 ? '#b45309' : 'var(--primary)' }}>
              {value.weeklyOffDays.length > 0 ? value.weeklyOffDays.join(', ') : 'None (Open all 7 days)'}
            </strong>
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {ALL_WEEKDAYS.map((day) => {
            const isWorking = value.workingDays.includes(day);
            return (
              <button
                key={day}
                type="button"
                onClick={() => toggleDay(day)}
                aria-pressed={isWorking}
                style={{
                  padding: compact ? '7px 11px' : '8px 14px',
                  borderRadius: '10px',
                  border: isWorking ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: isWorking ? 'var(--primary)' : 'var(--surface-raised)',
                  color: isWorking ? 'white' : 'var(--text-muted)',
                  fontWeight: 700,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{day}</span>
                <span style={{ fontSize: '0.68rem', opacity: isWorking ? 0.9 : 0.75 }}>
                  {isWorking ? 'Open' : 'Off'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MODE SWITCH: SAME TIMINGS VS CUSTOM WEEKDAY TIMINGS */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px',
          padding: '10px 12px',
          borderRadius: '10px',
          border: '1px solid var(--border)',
          backgroundColor: 'var(--surface-raised)'
        }}
      >
        <label style={{ display: 'flex', alignItems: 'center', gap: '9px', cursor: 'pointer', fontSize: '0.84rem', fontWeight: 650, color: 'var(--text-main)' }}>
          <input
            type="checkbox"
            checked={value.useCustomWeekdaySchedules}
            onChange={(e) => {
              const checked = e.target.checked;
              onChange({
                ...value,
                useCustomWeekdaySchedules: checked,
                daySchedules: checked
                  ? syncAllDaysFromGlobal(value.openingTime, value.closingTime, value.breaks)
                  : value.daySchedules
              });
            }}
            style={{ width: '16px', height: '16px', accentColor: 'var(--primary)', cursor: 'pointer' }}
          />
          Configure different timings & breaks for different weekdays
        </label>

        {value.useCustomWeekdaySchedules && (
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                daySchedules: syncAllDaysFromGlobal(value.openingTime, value.closingTime, value.breaks)
              })
            }
            style={{
              background: 'none',
              border: '1px solid var(--border)',
              borderRadius: '8px',
              padding: '4px 10px',
              fontSize: '0.75rem',
              fontWeight: 700,
              color: 'var(--primary-dark)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              backgroundColor: 'var(--surface)'
            }}
          >
            <Copy size={12} /> Copy default hours to all working days
          </button>
        )}
      </div>

      {/* GLOBAL CLINIC HOURS + MULTIPLE BREAKS */}
      {!value.useCustomWeekdaySchedules ? (
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: '14px',
            padding: compact ? '12px 14px' : '16px',
            backgroundColor: 'var(--surface)',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px'
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }} className="grid-2-mobile">
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', display: 'block', marginBottom: '5px' }}>
                Clinic Opening Time *
              </label>
              <input
                type="time"
                aria-label="Clinic Opening Time"
                value={value.openingTime}
                onChange={(e) => updateGlobalHours('openingTime', e.target.value)}
                style={inputStyle}
              />
              <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '3px', display: 'block' }}>
                Opens at {format12HourLabel(value.openingTime)} IST
              </span>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-main)', display: 'block', marginBottom: '5px' }}>
                Clinic Closing Time *
              </label>
              <input
                type="time"
                aria-label="Clinic Closing Time"
                value={value.closingTime}
                onChange={(e) => updateGlobalHours('closingTime', e.target.value)}
                style={inputStyle}
              />
              <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginTop: '3px', display: 'block' }}>
                Closes at {format12HourLabel(value.closingTime)} IST
              </span>
            </div>
          </div>

          {/* MULTIPLE BREAKS */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '12px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Coffee size={15} style={{ color: 'var(--primary)' }} /> Break Periods ({value.breaks.length})
              </span>
              <Button type="button" variant="outline" onClick={addGlobalBreak} style={{ padding: '5px 10px', fontSize: '0.78rem', borderRadius: '8px' }}>
                <Plus size={13} /> Add Break
              </Button>
            </div>

            {value.breaks.length === 0 ? (
              <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
                No breaks configured. Continuous {value.slotDurationMinutes}-min slots will be generated between opening and closing times.
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {value.breaks.map((brk, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(110px, 1.2fr) minmax(105px, 1fr) minmax(105px, 1fr) auto',
                      gap: '8px',
                      alignItems: 'center',
                      padding: '8px 10px',
                      borderRadius: '10px',
                      backgroundColor: 'var(--surface-raised)',
                      border: '1px solid var(--border)'
                    }}
                    className="grid-2-mobile"
                  >
                    <input
                      type="text"
                      placeholder="Break label (e.g. Lunch)"
                      aria-label={`Break ${idx + 1} Label`}
                      value={brk.label || ''}
                      onChange={(e) => {
                        const next = [...value.breaks];
                        next[idx] = { ...next[idx], label: e.target.value };
                        updateGlobalBreaks(next);
                      }}
                      style={{ ...inputStyle, height: '36px', fontSize: '0.82rem' }}
                    />
                    <input
                      type="time"
                      aria-label={`Break ${idx + 1} Start Time`}
                      value={brk.startTime}
                      onChange={(e) => {
                        const next = [...value.breaks];
                        next[idx] = { ...next[idx], startTime: e.target.value };
                        updateGlobalBreaks(next);
                      }}
                      style={{ ...inputStyle, height: '36px', fontSize: '0.82rem' }}
                    />
                    <input
                      type="time"
                      aria-label={`Break ${idx + 1} End Time`}
                      value={brk.endTime}
                      onChange={(e) => {
                        const next = [...value.breaks];
                        next[idx] = { ...next[idx], endTime: e.target.value };
                        updateGlobalBreaks(next);
                      }}
                      style={{ ...inputStyle, height: '36px', fontSize: '0.82rem' }}
                    />
                    <button
                      type="button"
                      aria-label={`Remove Break ${idx + 1}`}
                      onClick={() => updateGlobalBreaks(value.breaks.filter((_, i) => i !== idx))}
                      style={{
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        backgroundColor: 'var(--error-light)',
                        color: 'var(--error)',
                        borderRadius: '8px',
                        width: '34px',
                        height: '34px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer'
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* CUSTOM PER-WEEKDAY TIMINGS */
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {ALL_WEEKDAYS.map((day) => {
            const isWorking = value.workingDays.includes(day);
            const cfg = value.daySchedules?.[day] || {
              enabled: isWorking,
              openingTime: value.openingTime,
              closingTime: value.closingTime,
              breaks: value.breaks
            };

            if (!isWorking) {
              return (
                <div
                  key={day}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 14px',
                    borderRadius: '12px',
                    border: '1px dashed var(--border)',
                    backgroundColor: 'var(--surface-raised)',
                    color: 'var(--text-muted)',
                    fontSize: '0.82rem'
                  }}
                >
                  <strong>{day}</strong>
                  <span>Weekly Off (Click day pill above to enable)</span>
                </div>
              );
            }

            const daySlotsCount = generateDailyRawSlots({ ...cfg, enabled: true }, value.slotDurationMinutes).length;

            return (
              <div
                key={day}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: '12px',
                  padding: '12px 14px',
                  backgroundColor: 'var(--surface)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <strong style={{ fontSize: '0.88rem', color: 'var(--primary-dark)' }}>{day}</strong>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '2px 8px',
                        borderRadius: '9999px',
                        backgroundColor: 'var(--primary-light)',
                        color: 'var(--primary-dark)'
                      }}
                    >
                      {daySlotsCount} slots
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      updateDayConfig(day, (prev) => ({
                        ...prev,
                        breaks: [
                          ...prev.breaks,
                          {
                            startTime: prev.breaks.length === 0 ? '13:00' : '17:00',
                            endTime: prev.breaks.length === 0 ? '14:00' : '17:30',
                            label: 'Break'
                          }
                        ]
                      }))
                    }
                    style={{
                      background: 'none',
                      border: '1px solid var(--border)',
                      borderRadius: '8px',
                      padding: '4px 9px',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      color: 'var(--primary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <Plus size={12} /> Break
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }} className="grid-2-mobile">
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                      Opens ({format12HourLabel(cfg.openingTime)})
                    </label>
                    <input
                      type="time"
                      value={cfg.openingTime}
                      onChange={(e) => updateDayConfig(day, (prev) => ({ ...prev, openingTime: e.target.value }))}
                      style={{ ...inputStyle, height: '36px' }}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: '0.74rem', fontWeight: 650, color: 'var(--text-muted)', display: 'block', marginBottom: '3px' }}>
                      Closes ({format12HourLabel(cfg.closingTime)})
                    </label>
                    <input
                      type="time"
                      value={cfg.closingTime}
                      onChange={(e) => updateDayConfig(day, (prev) => ({ ...prev, closingTime: e.target.value }))}
                      style={{ ...inputStyle, height: '36px' }}
                    />
                  </div>
                </div>

                {cfg.breaks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {cfg.breaks.map((b, bIdx) => (
                      <div
                        key={bIdx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '1.1fr 1fr 1fr auto',
                          gap: '6px',
                          alignItems: 'center'
                        }}
                        className="grid-2-mobile"
                      >
                        <input
                          type="text"
                          placeholder="Label"
                          value={b.label || ''}
                          onChange={(e) =>
                            updateDayConfig(day, (prev) => {
                              const nextBreaks = [...prev.breaks];
                              nextBreaks[bIdx] = { ...nextBreaks[bIdx], label: e.target.value };
                              return { ...prev, breaks: nextBreaks };
                            })
                          }
                          style={{ ...inputStyle, height: '34px', fontSize: '0.78rem' }}
                        />
                        <input
                          type="time"
                          value={b.startTime}
                          onChange={(e) =>
                            updateDayConfig(day, (prev) => {
                              const nextBreaks = [...prev.breaks];
                              nextBreaks[bIdx] = { ...nextBreaks[bIdx], startTime: e.target.value };
                              return { ...prev, breaks: nextBreaks };
                            })
                          }
                          style={{ ...inputStyle, height: '34px', fontSize: '0.78rem' }}
                        />
                        <input
                          type="time"
                          value={b.endTime}
                          onChange={(e) =>
                            updateDayConfig(day, (prev) => {
                              const nextBreaks = [...prev.breaks];
                              nextBreaks[bIdx] = { ...nextBreaks[bIdx], endTime: e.target.value };
                              return { ...prev, breaks: nextBreaks };
                            })
                          }
                          style={{ ...inputStyle, height: '34px', fontSize: '0.78rem' }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            updateDayConfig(day, (prev) => ({
                              ...prev,
                              breaks: prev.breaks.filter((_, i) => i !== bIdx)
                            }))
                          }
                          aria-label={`Remove ${day} break ${bIdx + 1}`}
                          style={{
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            backgroundColor: 'var(--error-light)',
                            color: 'var(--error)',
                            borderRadius: '8px',
                            width: '32px',
                            height: '32px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* VALIDATION FEEDBACK */}
      {liveError && (
        <div
          style={{
            backgroundColor: 'var(--error-light)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: 'var(--error)',
            borderRadius: '10px',
            padding: '10px 12px',
            fontSize: '0.82rem',
            fontWeight: 650
          }}
        >
          {liveError}
        </div>
      )}

      {/* LIVE GENERATED SLOTS PREVIEW */}
      <div
        style={{
          border: '1px solid rgba(5, 150, 105, 0.25)',
          borderRadius: '12px',
          padding: '12px 14px',
          backgroundColor: 'var(--primary-light)'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--primary-dark)' }}>
            <Clock size={14} style={{ verticalAlign: 'middle', marginRight: '6px' }} />
            <strong>{previewSlots.length} automatic slots</strong> generated on{' '}
            <strong>{activePreviewDay}</strong>
            {previewSlots.length > 0 && (
              <span style={{ marginLeft: '6px', opacity: 0.9 }}>
                ({previewSlots[0].startTime} – {previewSlots[previewSlots.length - 1].endTime}, {value.slotDurationMinutes}m each)
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {value.useCustomWeekdaySchedules && value.workingDays.length > 1 && (
              <select
                aria-label="Preview weekday"
                value={activePreviewDay}
                onChange={(e) => setPreviewDay(e.target.value as WeekdayAbbrev)}
                style={{
                  border: '1px solid rgba(5, 150, 105, 0.35)',
                  borderRadius: '8px',
                  padding: '3px 8px',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  backgroundColor: 'var(--surface)',
                  color: 'var(--primary-dark)'
                }}
              >
                {value.workingDays.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowSlotPreview((prev) => !prev)}
              style={{
                background: 'var(--surface)',
                border: '1px solid rgba(5, 150, 105, 0.35)',
                borderRadius: '8px',
                padding: '4px 10px',
                fontSize: '0.76rem',
                fontWeight: 700,
                color: 'var(--primary-dark)',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              {showSlotPreview ? 'Hide Slots' : 'Preview Slots'}
              {showSlotPreview ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            </button>
          </div>
        </div>

        {showSlotPreview && (
          <div
            style={{
              marginTop: '10px',
              paddingTop: '10px',
              borderTop: '1px solid rgba(5, 150, 105, 0.2)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: '6px',
              maxHeight: '190px',
              overflowY: 'auto'
            }}
          >
            {previewSlots.map((s) => (
              <span
                key={s.time}
                style={{
                  fontSize: '0.73rem',
                  fontWeight: 650,
                  padding: '4px 8px',
                  borderRadius: '8px',
                  backgroundColor: 'var(--surface)',
                  border: '1px solid rgba(5, 150, 105, 0.25)',
                  color: 'var(--primary-dark)'
                }}
              >
                {s.time}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* BLOCKED SPECIFIC DATES (OPTIONAL IN SETTINGS / DASHBOARD) */}
      {showBlockedDates && (
        <div
          style={{
            border: '1px solid var(--border)',
            borderRadius: '14px',
            padding: '14px 16px',
            backgroundColor: 'var(--surface)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
            <span style={{ fontSize: '0.86rem', fontWeight: 750, color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
              <CalendarOff size={16} style={{ color: '#b45309' }} /> Blocked Specific Dates / Holidays
            </span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
              Existing confirmed appointments stay preserved.
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(150px, 1fr) minmax(180px, 1.5fr) auto',
              gap: '8px',
              alignItems: 'center'
            }}
            className="grid-2-mobile"
          >
            <input
              type="date"
              aria-label="Date to block"
              min={getIstTodayStr()}
              value={blockDateInput}
              onChange={(e) => {
                setBlockDateInput(e.target.value);
                if (blockError) setBlockError('');
              }}
              style={inputStyle}
            />
            <input
              type="text"
              placeholder="Optional reason (e.g. Medical Conference)"
              value={blockReasonInput}
              onChange={(e) => setBlockReasonInput(e.target.value)}
              style={inputStyle}
            />
            <Button type="button" variant="outline" onClick={handleAddBlockedDate} style={{ height: '40px', borderRadius: '10px', whiteSpace: 'nowrap' }}>
              <Plus size={14} /> Block Date
            </Button>
          </div>

          {blockError && (
            <span style={{ fontSize: '0.78rem', color: 'var(--error)', fontWeight: 600 }}>{blockError}</span>
          )}

          {blockedDates.length === 0 ? (
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>
              No dates are currently blocked.
            </p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {blockedDates.map((item) => (
                <div
                  key={item.date}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 10px',
                    borderRadius: '10px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                    fontSize: '0.78rem',
                    fontWeight: 650
                  }}
                >
                  <span>
                    {item.date}
                    {item.reason ? ` — ${item.reason}` : ''}
                  </span>
                  <button
                    type="button"
                    aria-label={`Unblock ${item.date}`}
                    onClick={() => handleRemoveBlockedDate(item.date)}
                    style={{
                      background: 'none',
                      border: 'none',
                      color: '#b45309',
                      cursor: 'pointer',
                      padding: '2px',
                      display: 'flex',
                      alignItems: 'center'
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
