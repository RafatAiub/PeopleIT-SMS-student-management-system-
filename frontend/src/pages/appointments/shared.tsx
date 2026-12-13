import React from 'react';
import { CalendarPlus, MapPin, Video } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { formatDate, useLocale, useT } from '@/i18n';
import toast from 'react-hot-toast';
import { STATUS_META, downloadIcs, type AppointmentStatus, type Mode, type Slot } from './appointments.api';

// =============================================================================
// T9 appointments — small shared pieces (status badge, date/time, place,
// slot picker, calendar button).
// =============================================================================

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Latin → Bangla digits when the user reads Bangla numerals. */
export function useDigits() {
  const { numerals } = useLocale();
  return React.useCallback((s: string) => (numerals === 'beng' ? s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : s), [numerals]);
}

/** B116: 'HH:MM' → '2:00 PM' (same clock as the teacher's time inputs), with locale digits. */
export function useTime12() {
  const digits = useDigits();
  return React.useCallback(
    (hhmm: string) => {
      const [hStr, mStr = '00'] = (hhmm || '').split(':');
      const h = parseInt(hStr, 10);
      if (Number.isNaN(h)) return digits(hhmm || '');
      return digits(`${h % 12 === 0 ? 12 : h % 12}:${mStr} ${h >= 12 ? 'PM' : 'AM'}`);
    },
    [digits],
  );
}

/** A school-local YYYY-MM-DD as a display date (noon UTC never crosses a date line). */
export const dayLabel = (dateKey: string) => formatDate(`${dateKey}T12:00:00Z`);

export function useWeekday() {
  const { lang } = useLocale();
  return React.useCallback(
    (dateKey: string, style: 'short' | 'long' = 'short') =>
      new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-GB', { weekday: style, timeZone: 'UTC' }).format(new Date(`${dateKey}T12:00:00Z`)),
    [lang],
  );
}

export const StatusBadge: React.FC<{ status: AppointmentStatus }> = ({ status }) => {
  const t = useT();
  const m = STATUS_META[status];
  return <Badge variant={m.variant} dot>{t(m.label)}</Badge>;
};

export const PlaceLine: React.FC<{ mode: Mode; location: string | null; meetingUrl: string | null }> = ({ mode, location, meetingUrl }) => {
  const t = useT();
  if (mode === 'ONLINE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 min-w-0">
        <Video className="w-4 h-4 shrink-0" aria-hidden />
        {meetingUrl ? (
          <a href={meetingUrl} target="_blank" rel="noopener noreferrer" className="text-primary-700 dark:text-primary-400 underline underline-offset-2 truncate">
            {t('Join online meeting')}
          </a>
        ) : (
          t('Online')
        )}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 min-w-0">
      <MapPin className="w-4 h-4 shrink-0" aria-hidden />
      <span className="truncate">{location || t('At school')}</span>
    </span>
  );
};

export const CalendarButton: React.FC<{ id: string; date: string }> = ({ id, date }) => {
  const t = useT();
  const [busy, setBusy] = React.useState(false);
  return (
    <Button
      size="sm"
      variant="ghost"
      leftIcon={<CalendarPlus className="w-4 h-4" />}
      isLoading={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await downloadIcs(id, date);
        } catch {
          toast.error(t('Could not download the calendar file'));
        } finally {
          setBusy(false);
        }
      }}
    >
      {t('Add to calendar')}
    </Button>
  );
};

/**
 * Date chips + time buttons. Accessible: the dates are a radiogroup and each
 * time is a toggle button with its full date/time as the accessible name.
 */
export const SlotPicker: React.FC<{
  slots: Slot[];
  value: string | null;
  onChange: (startAt: string) => void;
  emptyText: string;
}> = ({ slots, value, onChange, emptyText }) => {
  const t = useT();
  const digits = useDigits();
  const time12 = useTime12();
  const weekday = useWeekday();
  const days = React.useMemo(() => [...new Set(slots.map((s) => s.date))], [slots]);
  const [day, setDay] = React.useState<string | null>(null);
  const activeDay = day && days.includes(day) ? day : days[0] ?? null;
  if (slots.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">{emptyText}</p>;
  const daySlots = slots.filter((s) => s.date === activeDay);
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label={t('Day')} className="flex gap-2 overflow-x-auto scrollbar-none -mx-1 px-1 pb-1">
        {days.map((d) => {
          const on = d === activeDay;
          return (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => setDay(d)}
              className={`shrink-0 rounded-xl border px-3 py-2 text-left min-w-[4.5rem] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                on
                  ? 'border-primary-600 bg-primary-50 text-primary-800 dark:bg-primary-500/15 dark:text-primary-200'
                  : 'border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/5'
              }`}
            >
              <span className="block text-xs">{weekday(d)}</span>
              <span className="block text-sm font-semibold">{dayLabel(d)}</span>
            </button>
          );
        })}
      </div>
      <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2" aria-label={t('Times')}>
        {daySlots.map((s) => {
          const on = value === s.startAt;
          return (
            <button
              key={s.startAt}
              type="button"
              aria-pressed={on}
              aria-label={`${dayLabel(s.date)} ${s.startTime}–${s.endTime}${s.mode === 'ONLINE' ? `, ${t('Online')}` : ''}`}
              onClick={() => onChange(s.startAt)}
              className={`min-h-11 rounded-lg border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-600 ${
                on
                  ? 'border-primary-700 bg-primary-700 text-white'
                  : 'border-slate-300 dark:border-white/12 text-slate-800 dark:text-slate-100 hover:border-primary-600 hover:bg-primary-50 dark:hover:bg-white/5'
              }`}
            >
              {time12(s.startTime)}
              {s.mode === 'ONLINE' && <Video className="inline w-3.5 h-3.5 ml-1 -mt-0.5" aria-hidden />}
            </button>
          );
        })}
      </div>
    </div>
  );
};
