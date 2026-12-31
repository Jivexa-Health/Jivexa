import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  DoctorScheduleDashboardResponse,
  SlotAvailability,
  getOwnDoctorScheduleApi,
  updateOwnDoctorAvailabilityApi
} from '../../services/doctorService';
import {
  ALL_WEEKDAYS,
  AvailabilitySchedule,
  createDefaultAvailabilitySchedule,
  format12HourLabel,
  getIstTodayStr,
  hydrateScheduleFromProfile,
  validateAvailabilityScheduleClient
} from '../../utils/scheduleUtils';
import { AvailabilityScheduleEditor, BlockedDateItem } from './AvailabilityScheduleEditor';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';
import {
  AlertTriangle,
  Calendar,
  CalendarCheck,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Edit3,
  Globe,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';

export interface DoctorAvailabilitySectionProps {
  onScheduleSaved?: (message: string) => void;
}

type SlotFilter = 'all' | 'available' | 'booked' | 'completed';

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

const WEEKDAY_OFFSET_MONDAY_FIRST: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6
};

const shiftMonth = (monthStr: string, delta: number): string => {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
};

const formatMonthTitle = (monthStr: string): string => {
  const [y, m] = monthStr.split('-').map(Number);
  return `${MONTH_NAMES[(m || 1) - 1] || ''} ${y || ''}`;
};

export const DoctorAvailabilitySection: React.FC<DoctorAvailabilitySectionProps> = ({
  onScheduleSaved
}) => {
  const istToday = useMemo(() => getIstTodayStr(), []);
  const [selectedDate, setSelectedDate] = useState<string>(istToday);
  const [calendarMonth, setCalendarMonth] = useState<string>(istToday.slice(0, 7));
  const [slotFilter, setSlotFilter] = useState<SlotFilter>('all');
  const [scheduleData, setScheduleData] = useState<DoctorScheduleDashboardResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Quick block date state
  const [blockReason, setBlockReason] = useState('');
  const [isTogglingBlock, setIsTogglingBlock] = useState(false);

  // Edit Availability modal
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [draftSchedule, setDraftSchedule] = useState<AvailabilitySchedule>(() =>
    createDefaultAvailabilitySchedule()
  );
  const [draftBlockedDates, setDraftBlockedDates] = useState<BlockedDateItem[]>([]);
  const [editError, setEditError] = useState('');
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);

  const loadSchedule = useCallback(async (date = selectedDate, month = calendarMonth) => {
    setIsLoading(true);
    setLoadError('');
    const res = await getOwnDoctorScheduleApi({ date, month });
    if (res.success) {
      setScheduleData(res);
    } else {
      setLoadError(res.error || 'Failed to load availability schedule.');
    }
    setIsLoading(false);
  }, [selectedDate, calendarMonth]);

  useEffect(() => {
    loadSchedule(selectedDate, calendarMonth);
  }, [loadSchedule, selectedDate, calendarMonth]);

  const handleOpenEditModal = () => {
    setEditError('');
    if (scheduleData?.availabilitySchedule) {
      setDraftSchedule(hydrateScheduleFromProfile({ availabilitySchedule: scheduleData.availabilitySchedule }));
      setDraftBlockedDates(scheduleData.blockedDateDetails || []);
    } else {
      setDraftSchedule(createDefaultAvailabilitySchedule());
      setDraftBlockedDates([]);
    }
    setIsEditModalOpen(true);
  };

  const handleSaveAvailability = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateAvailabilityScheduleClient(draftSchedule);
    if (err) {
      setEditError(err);
      return;
    }

    setEditError('');
    setIsSavingSchedule(true);
    const blockedDateReasons: Record<string, string> = {};
    draftBlockedDates.forEach((b) => {
      if (b.reason) blockedDateReasons[b.date] = b.reason;
    });

    const res = await updateOwnDoctorAvailabilityApi({
      availabilitySchedule: draftSchedule,
      blockedDates: draftBlockedDates.map((b) => b.date),
      blockedDateReasons,
      slotDurationMinutes: draftSchedule.slotDurationMinutes
    });
    setIsSavingSchedule(false);

    if (res.success) {
      setIsEditModalOpen(false);
      await loadSchedule(selectedDate, calendarMonth);
      onScheduleSaved?.(res.message || 'Availability schedule updated cleanly.');
    } else {
      setEditError(res.error || 'Failed to save schedule changes.');
    }
  };

  const handleToggleBlockSelectedDate = async () => {
    if (!scheduleData?.selectedDay) return;
    setIsTogglingBlock(true);
    const currentlyBlocked = Boolean(scheduleData.selectedDay.isBlockedDate);
    const res = currentlyBlocked
      ? await updateOwnDoctorAvailabilityApi({ unblockDate: selectedDate })
      : await updateOwnDoctorAvailabilityApi({
          blockDate: { date: selectedDate, reason: blockReason.trim() || 'Doctor unavailable' }
        });
    setIsTogglingBlock(false);

    if (res.success) {
      setBlockReason('');
      await loadSchedule(selectedDate, calendarMonth);
      onScheduleSaved?.(
        currentlyBlocked
          ? `Unblocked ${selectedDate}. Automatic slots restored.`
          : `Blocked ${selectedDate}. Existing confirmed appointments remain preserved.`
      );
    } else {
      setLoadError(res.error || 'Could not update blocked date status.');
    }
  };

  const selectedDay = scheduleData?.selectedDay;
  const todayDay = scheduleData?.todayAvailability;
  const upcomingTotals = useMemo(() => {
    const days = scheduleData?.weeklyOverview || [];
    return days.reduce(
      (acc, d) => ({
        available: acc.available + (d.summary?.available || 0),
        booked: acc.booked + (d.summary?.booked || 0),
        completed: acc.completed + (d.summary?.completed || 0)
      }),
      { available: 0, booked: 0, completed: 0 }
    );
  }, [scheduleData?.weeklyOverview]);

  const filteredSlots: SlotAvailability[] = useMemo(() => {
    const slots = selectedDay?.slots || [];
    if (slotFilter === 'available') return slots.filter((s) => s.available);
    if (slotFilter === 'booked') return slots.filter((s) => s.status === 'booked');
    if (slotFilter === 'completed') return slots.filter((s) => s.status === 'completed');
    return slots;
  }, [selectedDay?.slots, slotFilter]);

  const firstDayPadding = useMemo(() => {
    const firstDayName = scheduleData?.calendarDays?.[0]?.dayName || 'Mon';
    return WEEKDAY_OFFSET_MONDAY_FIRST[firstDayName] ?? 0;
  }, [scheduleData?.calendarDays]);

  const sched = scheduleData?.availabilitySchedule;

  if (isLoading && !scheduleData) {
    return (
      <Card style={{ padding: '48px 20px', textAlign: 'center', borderRadius: '20px' }}>
        <RefreshCw size={26} className="animate-spin" style={{ color: 'var(--primary)', margin: '0 auto 10px auto' }} />
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>Loading Availability & Automatic Slots...</p>
      </Card>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* HEADER BAR */}
      <Card style={{ borderRadius: '20px', padding: '20px 24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h2 style={{ fontSize: '1.22rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                Availability & Automatic Slots
              </h2>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '3px 10px',
                  borderRadius: '9999px',
                  backgroundColor: 'var(--primary-light)',
                  color: 'var(--primary-dark)',
                  border: '1px solid rgba(5, 150, 105, 0.25)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                <Globe size={12} /> Asia/Kolkata (IST) • {sched?.slotDurationMinutes || 15} min slots
              </span>
            </div>
            <p style={{ margin: '4px 0 0 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Slots are generated automatically from your clinic hours, break periods, weekly offs, and blocked dates.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Button
              variant="outline"
              onClick={() => loadSchedule(selectedDate, calendarMonth)}
              style={{ borderRadius: '10px' }}
            >
              <RefreshCw size={15} className={isLoading ? 'animate-spin' : ''} />
              Refresh Slots
            </Button>
            <Button onClick={handleOpenEditModal} style={{ borderRadius: '10px', fontWeight: 800 }}>
              <Edit3 size={15} />
              Update Availability
            </Button>
          </div>
        </div>

        {loadError && (
          <div style={{ marginTop: '12px', padding: '10px 12px', borderRadius: '10px', backgroundColor: 'var(--error-light)', color: 'var(--error)', fontSize: '0.82rem', fontWeight: 650 }}>
            {loadError}
          </div>
        )}
      </Card>

      {/* TODAY + UPCOMING 7-DAY KPI STRIP */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px' }} className="grid-2-mobile">
        {[
          {
            label: "Today's Slots",
            value: todayDay?.summary?.totalGenerated ?? 0,
            sub: `${todayDay?.summary?.available ?? 0} open right now`,
            icon: <Clock size={17} />,
            bg: '#ecfdf5',
            color: '#047857'
          },
          {
            label: 'Upcoming Available (7d)',
            value: upcomingTotals.available,
            sub: 'Ready for booking',
            icon: <CalendarCheck size={17} />,
            bg: '#f0fdfa',
            color: '#0f766e'
          },
          {
            label: 'Booked Slots (7d)',
            value: upcomingTotals.booked,
            sub: 'Active confirmed/pending',
            icon: <ShieldCheck size={17} />,
            bg: '#fffbeb',
            color: '#b45309'
          },
          {
            label: `Completed (${selectedDate})`,
            value: selectedDay?.summary?.completed ?? 0,
            sub: `${upcomingTotals.completed} completed in 7d`,
            icon: <CheckCircle2 size={17} />,
            bg: '#eff6ff',
            color: '#1d4ed8'
          }
        ].map((metric) => (
          <Card key={metric.label} className="saas-card" style={{ padding: '18px', borderRadius: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                {metric.label}
              </span>
              <span style={{ width: '32px', height: '32px', borderRadius: '10px', backgroundColor: metric.bg, color: metric.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {metric.icon}
              </span>
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--text-main)' }}>
              {metric.value}
            </div>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '2px' }}>{metric.sub}</div>
          </Card>
        ))}
      </div>

      {/* CALENDAR VIEW + SELECTED DATE SLOTS PANEL */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(290px, 1fr) minmax(340px, 1.5fr)', gap: '18px', alignItems: 'start' }} className="tablet-stack-grid">
        {/* MONTHLY CALENDAR VIEW */}
        <Card
          style={{ borderRadius: '20px', padding: '20px' }}
          title={
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '1rem', fontWeight: 800 }}>
                <Calendar size={18} style={{ color: 'var(--primary)' }} /> Calendar View
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setCalendarMonth((m) => shiftMonth(m, -1))}
                  style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <ChevronLeft size={15} />
                </button>
                <span style={{ fontSize: '0.84rem', fontWeight: 750, minWidth: '115px', textAlign: 'center' }}>
                  {formatMonthTitle(calendarMonth)}
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => setCalendarMonth((m) => shiftMonth(m, 1))}
                  style={{ width: '30px', height: '30px', borderRadius: '8px', border: '1px solid var(--border)', backgroundColor: 'var(--surface)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>
          }
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '5px', textAlign: 'center', marginBottom: '6px' }}>
            {ALL_WEEKDAYS.map((d) => (
              <div key={d} style={{ fontSize: '0.7rem', fontWeight: 800, color: 'var(--text-muted)', padding: '4px 0' }}>
                {d}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '5px' }}>
            {Array.from({ length: firstDayPadding }).map((_, i) => (
              <div key={`pad-${i}`} />
            ))}
            {(scheduleData?.calendarDays || []).map((day) => {
              const isSelected = day.date === selectedDate;
              let bg = 'var(--surface)';
              let border = '1px solid var(--border)';
              let fg = 'var(--text-main)';

              if (day.isBlockedDate) {
                bg = '#fffbeb';
                border = '1px solid #fcd34d';
                fg = '#92400e';
              } else if (day.isWeeklyOff) {
                bg = 'var(--surface-raised)';
                fg = 'var(--text-light)';
              } else if (day.availableCount > 0 && !day.isPast) {
                bg = 'var(--primary-light)';
                border = '1px solid rgba(5, 150, 105, 0.28)';
                fg = 'var(--primary-dark)';
              }

              if (isSelected) {
                border = '2px solid var(--primary)';
              }

              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDate(day.date)}
                  title={`${day.date} (${day.dayName})${day.isBlockedDate ? ' - Blocked' : day.isWeeklyOff ? ' - Weekly Off' : ` - ${day.availableCount} open, ${day.bookedCount} booked`}`}
                  style={{
                    padding: '6px 2px',
                    minHeight: '50px',
                    borderRadius: '10px',
                    border,
                    backgroundColor: bg,
                    color: fg,
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '2px',
                    boxShadow: isSelected ? '0 0 0 2px rgba(5, 150, 105, 0.18)' : 'none'
                  }}
                >
                  <span style={{ fontSize: '0.8rem', fontWeight: day.isToday || isSelected ? 900 : 700 }}>
                    {day.dayOfMonth}
                  </span>
                  <span style={{ fontSize: '0.62rem', fontWeight: 700, opacity: 0.85 }}>
                    {day.isBlockedDate
                      ? 'Blocked'
                      : day.isWeeklyOff
                        ? 'Off'
                        : day.bookedCount > 0
                          ? `${day.bookedCount} bkd`
                          : `${day.availableCount} op`}
                  </span>
                </button>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border)', fontSize: '0.73rem', color: 'var(--text-muted)' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: 'var(--primary-light)', border: '1px solid var(--primary)' }} /> Open
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#fffbeb', border: '1px solid #fcd34d' }} /> Blocked
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }} /> Weekly Off
            </span>
          </div>
        </Card>

        {/* SELECTED DATE SLOT VIEW */}
        <Card style={{ borderRadius: '20px', padding: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px', paddingBottom: '14px', borderBottom: '1px solid var(--border)' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '1.08rem', fontWeight: 800, margin: 0, color: 'var(--text-main)' }}>
                  {selectedDate === istToday ? `Today's Slots (${selectedDate})` : `Slots for ${selectedDate}`}
                </h3>
                {selectedDay?.dayName && (
                  <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '2px 9px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', border: '1px solid var(--border)' }}>
                    {selectedDay.dayName}
                  </span>
                )}
                {selectedDay?.isBlockedDate && (
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '2px 9px', borderRadius: '9999px', backgroundColor: '#fffbeb', color: '#b45309', border: '1px solid #fde68a' }}>
                    Blocked Date
                  </span>
                )}
                {selectedDay?.isWeeklyOff && !selectedDay.isBlockedDate && (
                  <span style={{ fontSize: '0.74rem', fontWeight: 800, padding: '2px 9px', borderRadius: '9999px', backgroundColor: 'var(--surface-raised)', color: 'var(--text-muted)' }}>
                    Weekly Off
                  </span>
                )}
              </div>
              <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                {selectedDay?.isBlockedDate
                  ? `Blocked${selectedDay.blockedReason ? `: ${selectedDay.blockedReason}` : ''}. No new public slots available.`
                  : selectedDay?.isWeeklyOff
                    ? 'Clinic is marked Weekly Off for this weekday.'
                    : `Hours: ${selectedDay?.openingTime || '—'} – ${selectedDay?.closingTime || '—'} IST • ${selectedDay?.summary?.totalGenerated || 0} total (${selectedDay?.summary?.available || 0} available, ${selectedDay?.summary?.booked || 0} booked)`}
              </p>
            </div>

            {/* QUICK BLOCK / UNBLOCK DATE */}
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              {!selectedDay?.isBlockedDate && !selectedDay?.isDatePast && (
                <input
                  type="text"
                  placeholder="Block reason (optional)"
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value)}
                  style={{
                    height: '36px',
                    padding: '4px 10px',
                    borderRadius: '9px',
                    border: '1px solid var(--border)',
                    fontSize: '0.8rem',
                    backgroundColor: 'var(--surface)',
                    color: 'var(--text-main)'
                  }}
                />
              )}
              {(!selectedDay?.isDatePast || selectedDay?.isBlockedDate) && (
                <Button
                  variant={selectedDay?.isBlockedDate ? 'outline' : 'secondary'}
                  isLoading={isTogglingBlock}
                  onClick={handleToggleBlockSelectedDate}
                  style={{ height: '36px', padding: '0 12px', fontSize: '0.8rem', borderRadius: '9px' }}
                >
                  <CalendarOff size={14} />
                  {selectedDay?.isBlockedDate ? 'Unblock Date' : 'Block Date'}
                </Button>
              )}
            </div>
          </div>

          {/* BREAK PERIODS BANNER */}
          {selectedDay && selectedDay.breaks && selectedDay.breaks.length > 0 && !selectedDay.isWeeklyOff && (
            <div
              style={{
                marginTop: '12px',
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: '#f8fafc',
                border: '1px solid var(--border)',
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
                fontSize: '0.8rem'
              }}
            >
              <span style={{ fontWeight: 750, color: 'var(--text-main)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Coffee size={14} style={{ color: 'var(--primary)' }} /> Break Periods (Excluded):
              </span>
              {selectedDay.breaks.map((b, idx) => (
                <span
                  key={idx}
                  style={{
                    padding: '2px 9px',
                    borderRadius: '9999px',
                    backgroundColor: 'var(--surface)',
                    border: '1px solid var(--border)',
                    fontWeight: 650,
                    color: 'var(--text-muted)'
                  }}
                >
                  {b.label || 'Break'}: {b.startTime} – {b.endTime}
                </span>
              ))}
            </div>
          )}

          {/* STATUS FILTER TABS */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '14px' }}>
            {[
              { id: 'all', label: `All (${selectedDay?.slots.length || 0})` },
              { id: 'available', label: `Available (${selectedDay?.summary?.available || 0})` },
              { id: 'booked', label: `Booked (${selectedDay?.slots.filter((s) => s.status === 'booked').length || 0})` },
              { id: 'completed', label: `Completed (${selectedDay?.slots.filter((s) => s.status === 'completed').length || 0})` }
            ].map((tab) => {
              const active = slotFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSlotFilter(tab.id as SlotFilter)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '9999px',
                    border: active ? '1.5px solid var(--primary)' : '1px solid var(--border)',
                    backgroundColor: active ? 'var(--primary)' : 'var(--surface)',
                    color: active ? 'white' : 'var(--text-main)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* SLOT CHIPS */}
          <div style={{ marginTop: '14px' }}>
            {filteredSlots.length === 0 ? (
              <div style={{ padding: '28px 16px', textAlign: 'center', color: 'var(--text-muted)', backgroundColor: 'var(--surface-raised)', borderRadius: '12px' }}>
                No slots match this filter for {selectedDate}.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(156px, 1fr))', gap: '8px' }}>
                {filteredSlots.map((slot) => {
                  let cardBg = 'var(--primary-light)';
                  let cardBorder = '1px solid rgba(5, 150, 105, 0.28)';
                  let cardColor = 'var(--primary-dark)';
                  let badgeText = 'Available';

                  if (slot.status === 'booked') {
                    cardBg = '#065f46';
                    cardBorder = '1px solid #064e3b';
                    cardColor = 'white';
                    badgeText = slot.appointment?.status || 'Booked';
                  } else if (slot.status === 'completed') {
                    cardBg = '#eff6ff';
                    cardBorder = '1px solid #bfdbfe';
                    cardColor = '#1e40af';
                    badgeText = 'Completed';
                  } else if (slot.status === 'past') {
                    cardBg = 'var(--surface-raised)';
                    cardBorder = '1px solid var(--border)';
                    cardColor = 'var(--text-light)';
                    badgeText = 'Past';
                  }

                  return (
                    <div
                      key={slot.time}
                      style={{
                        padding: '9px 10px',
                        borderRadius: '10px',
                        backgroundColor: cardBg,
                        border: cardBorder,
                        color: cardColor,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '3px'
                      }}
                    >
                      <span style={{ fontSize: '0.78rem', fontWeight: 800 }}>{slot.time}</span>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, opacity: 0.9 }}>
                        {badgeText}
                        {slot.appointment?.patientName ? ` • ${slot.appointment.patientName}` : ''}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* PRESERVED APPOINTMENTS OUTSIDE CURRENT SCHEDULE */}
          {selectedDay?.preservedAppointments && selectedDay.preservedAppointments.length > 0 && (
            <div
              style={{
                marginTop: '14px',
                padding: '12px 14px',
                borderRadius: '12px',
                backgroundColor: '#fffbeb',
                border: '1px solid #fde68a'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', color: '#92400e', fontSize: '0.84rem', fontWeight: 800 }}>
                <AlertTriangle size={16} /> Preserved Appointments Outside Updated Schedule ({selectedDay.preservedAppointments.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {selectedDay.preservedAppointments.map((appt) => (
                  <div
                    key={appt.id}
                    style={{
                      fontSize: '0.8rem',
                      color: '#78350f',
                      backgroundColor: 'rgba(255,255,255,0.75)',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '8px'
                    }}
                  >
                    <strong>{appt.patientName}</strong>
                    <span>{appt.time} • {appt.status} ({appt.consultationType})</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* WEEKLY SCHEDULE & UPCOMING 7 DAYS BREAKDOWN */}
      <Card
        style={{ borderRadius: '20px', padding: '20px' }}
        title="Weekly Schedule & Upcoming 7-Day Slot Summary"
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(195px, 1fr))', gap: '12px' }}>
          {(scheduleData?.weeklyOverview || []).map((day) => {
            const isSel = day.date === selectedDate;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(day.date)}
                className="saas-card saas-card-interactive"
                style={{
                  textAlign: 'left',
                  padding: '14px',
                  borderRadius: '14px',
                  border: isSel ? '2px solid var(--primary)' : '1px solid var(--border)',
                  backgroundColor: isSel ? 'var(--primary-light)' : 'var(--surface)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>
                    {day.dayName} • {day.date.slice(5)}
                  </strong>
                  {day.date === istToday && (
                    <span style={{ fontSize: '0.66rem', fontWeight: 800, padding: '2px 7px', borderRadius: '9999px', backgroundColor: 'var(--primary)', color: 'white' }}>
                      Today
                    </span>
                  )}
                </div>

                {day.isBlockedDate ? (
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#b45309' }}>
                    Blocked{day.blockedReason ? `: ${day.blockedReason}` : ''}
                  </span>
                ) : day.isWeeklyOff ? (
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-muted)' }}>Weekly Off</span>
                ) : (
                  <>
                    <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {day.openingTime} – {day.closingTime}
                    </span>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', fontSize: '0.74rem', fontWeight: 700 }}>
                      <span style={{ color: 'var(--primary-dark)' }}>{day.summary?.available || 0} open</span>
                      <span style={{ color: '#b45309' }}>{day.summary?.booked || 0} booked</span>
                      {(day.summary?.completed || 0) > 0 && (
                        <span style={{ color: '#1d4ed8' }}>{day.summary?.completed} done</span>
                      )}
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>

        {/* CONFIGURED WEEKLY TEMPLATE ROW */}
        {sched && (
          <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {ALL_WEEKDAYS.map((day) => {
              const cfg = sched.daySchedules?.[day] || {
                enabled: sched.workingDays.includes(day),
                openingTime: sched.openingTime,
                closingTime: sched.closingTime,
                breaks: sched.breaks
              };
              const isOpen = sched.workingDays.includes(day);
              return (
                <div
                  key={day}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '10px',
                    border: '1px solid var(--border)',
                    backgroundColor: isOpen ? 'var(--surface)' : 'var(--surface-raised)',
                    fontSize: '0.74rem',
                    color: isOpen ? 'var(--text-main)' : 'var(--text-muted)'
                  }}
                >
                  <strong>{day}:</strong>{' '}
                  {isOpen
                    ? `${format12HourLabel(cfg.openingTime)}–${format12HourLabel(cfg.closingTime)}`
                    : 'Weekly Off'}
                </div>
              );
            })}
          </div>
        )}
      </Card>

      {/* UPDATE AVAILABILITY MODAL */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Update Availability Schedule & Blocked Dates"
      >
        <form onSubmit={handleSaveAvailability} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <AvailabilityScheduleEditor
            showBlockedDates
            value={draftSchedule}
            onChange={(next) => {
              setDraftSchedule(next);
              if (editError) setEditError('');
            }}
            blockedDates={draftBlockedDates}
            onBlockedDatesChange={setDraftBlockedDates}
            validationError={editError}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '8px', borderTop: '1px solid var(--border)' }}>
            <Button type="button" variant="outline" onClick={() => setIsEditModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={isSavingSchedule}>
              Save Availability Schedule
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
