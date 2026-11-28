// =============================================================================
// T9 Parent–teacher appointments — pure logic (no DB, no Express).
// Unit-tested in tests/t9-appointments-logic.test.ts.
//
//   • time-zone maths (school-local "HH:mm" on a date ⇄ UTC instant)
//   • slot generation: weekly rules + PTM days − exceptions − holidays
//   • cancel/reschedule cut-off and reminder windows
//   • the .ics calendar file
// =============================================================================

export const DEFAULT_TZ = 'Asia/Dhaka';
export const ACTIVE_STATUSES = ['PENDING', 'CONFIRMED'] as const;
export type AppointmentStatusName = 'PENDING' | 'CONFIRMED' | 'DECLINED' | 'CANCELLED' | 'ATTENDED' | 'NO_SHOW';
export type ModeName = 'IN_PERSON' | 'ONLINE';

const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

export function isHhmm(v: string): boolean {
  return HHMM.test(v);
}

export function isDateKey(v: string): boolean {
  if (!DATE_KEY.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** "09:30" → 570 */
export function hhmmToMinutes(v: string): number {
  const m = HHMM.exec(v);
  if (!m) throw new Error(`Invalid time "${v}"`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function minutesToHhmm(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Calendar weekday of a YYYY-MM-DD date (0 = Sunday). Zone-independent. */
export function weekdayOf(dateKey: string): number {
  return new Date(`${dateKey}T00:00:00Z`).getUTCDay();
}

export function addDays(dateKey: string, days: number): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Every date from `from` to `to` inclusive (capped to `max` days). */
export function dateRange(from: string, to: string, max = 62): string[] {
  const out: string[] = [];
  let d = from;
  while (d <= to && out.length < max) {
    out.push(d);
    d = addDays(d, 1);
  }
  return out;
}

const dtfCache = new Map<string, Intl.DateTimeFormat>();
function partsFormatter(timeZone: string): Intl.DateTimeFormat {
  let f = dtfCache.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    dtfCache.set(timeZone, f);
  }
  return f;
}

/** A valid IANA zone, or the default. */
export function safeTimeZone(tz: string | null | undefined): string {
  if (!tz) return DEFAULT_TZ;
  try {
    partsFormatter(tz);
    return tz;
  } catch {
    return DEFAULT_TZ;
  }
}

function zonedParts(instant: Date, timeZone: string) {
  const parts = partsFormatter(timeZone).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? '0');
  return { y: get('year'), mo: get('month'), d: get('day'), h: get('hour') % 24, mi: get('minute'), s: get('second') };
}

/** Offset (minutes east of UTC) of `timeZone` at `instant`. Asia/Dhaka → 360. */
export function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(instant.getTime() / 1000) * 1000) / 60000);
}

/** School-local date + "HH:mm" → the UTC instant. DST-safe (re-checks the offset). */
export function zonedToUtc(dateKey: string, hhmm: string, timeZone: string): Date {
  const [y, mo, d] = dateKey.split('-').map(Number);
  const min = hhmmToMinutes(hhmm);
  const guess = Date.UTC(y, mo - 1, d, Math.floor(min / 60), min % 60);
  let off = tzOffsetMinutes(new Date(guess), timeZone);
  let ts = guess - off * 60000;
  const off2 = tzOffsetMinutes(new Date(ts), timeZone);
  if (off2 !== off) {
    off = off2;
    ts = guess - off * 60000;
  }
  return new Date(ts);
}

/** UTC instant → school-local YYYY-MM-DD. */
export function dateKeyIn(instant: Date, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** UTC instant → school-local "HH:mm". */
export function hhmmIn(instant: Date, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')}`;
}

// ── Slot generation ──────────────────────────────────────────────────────────

export interface WeeklyRule {
  id: string;
  teacherId: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotMinutes: number;
  capacity: number;
  mode: ModeName;
  location: string | null;
  meetingUrl: string | null;
  validFrom: string | null; // YYYY-MM-DD
  validTo: string | null;
  active: boolean;
}

export interface PtmRule {
  id: string;
  date: string; // YYYY-MM-DD
  startTime: string;
  endTime: string;
  slotMinutes: number;
  capacity: number;
  mode: ModeName;
  location: string | null;
  meetingUrl: string | null;
  teacherIds: string[];
  active: boolean;
  title?: string;
}

export interface Slot {
  teacherId: string;
  dateKey: string;
  startTime: string;
  endTime: string;
  startAt: Date;
  endAt: Date;
  capacity: number;
  booked: number;
  available: number;
  mode: ModeName;
  location: string | null;
  meetingUrl: string | null;
  source: 'WEEKLY' | 'PTM';
  sourceId: string;
}

export interface SlotInput {
  teacherIds: string[];
  from: string; // YYYY-MM-DD inclusive
  to: string; // inclusive
  rules: WeeklyRule[];
  ptm: PtmRule[];
  /** `${teacherId}:${date}` the teacher is away. Blocks everything. */
  exceptions: Set<string>;
  /** School holiday dates. Block weekly slots only (PTM days are chosen on purpose). */
  holidays: Set<string>;
  blockHolidays: boolean;
  timeZone: string;
  now: Date;
  /** `${teacherId}|${startAt ISO}` → active bookings. */
  bookedCounts?: Map<string, number>;
  /** Keep slots that are fully booked (staff view). Default false. */
  includeFull?: boolean;
  /** Keep slots that already started (staff view). Default false. */
  includePast?: boolean;
}

export const slotKey = (teacherId: string, startAt: Date) => `${teacherId}|${startAt.toISOString()}`;

function cut(
  teacherId: string,
  dateKey: string,
  r: { startTime: string; endTime: string; slotMinutes: number; capacity: number; mode: ModeName; location: string | null; meetingUrl: string | null; id: string },
  source: 'WEEKLY' | 'PTM',
  tz: string,
): Omit<Slot, 'booked' | 'available'>[] {
  const out: Omit<Slot, 'booked' | 'available'>[] = [];
  const start = hhmmToMinutes(r.startTime);
  const end = hhmmToMinutes(r.endTime);
  const len = Math.max(5, Math.floor(r.slotMinutes));
  for (let m = start; m + len <= end; m += len) {
    const st = minutesToHhmm(m);
    const et = minutesToHhmm(m + len);
    out.push({
      teacherId,
      dateKey,
      startTime: st,
      endTime: et,
      startAt: zonedToUtc(dateKey, st, tz),
      endAt: zonedToUtc(dateKey, et, tz),
      capacity: Math.max(1, r.capacity),
      mode: r.mode,
      location: r.location,
      meetingUrl: r.meetingUrl,
      source,
      sourceId: r.id,
    });
  }
  return out;
}

/**
 * Every bookable slot for the teachers in the date range, sorted by time.
 * On a PTM date a participating teacher offers ONLY the PTM slots that day.
 * Overlapping rules never produce two slots with the same start time.
 */
export function generateSlots(input: SlotInput): Slot[] {
  const tz = safeTimeZone(input.timeZone);
  const days = dateRange(input.from, input.to);
  const out: Slot[] = [];
  const teachers = new Set(input.teacherIds);
  for (const teacherId of teachers) {
    for (const day of days) {
      if (input.exceptions.has(`${teacherId}:${day}`)) continue;
      const ptmToday = input.ptm.filter((p) => p.active && p.date === day && p.teacherIds.includes(teacherId));
      let raw: Omit<Slot, 'booked' | 'available'>[] = [];
      if (ptmToday.length > 0) {
        for (const p of ptmToday) raw.push(...cut(teacherId, day, p, 'PTM', tz));
      } else {
        if (input.blockHolidays && input.holidays.has(day)) continue;
        const dow = weekdayOf(day);
        const rules = input.rules.filter(
          (r) =>
            r.active &&
            r.teacherId === teacherId &&
            r.dayOfWeek === dow &&
            (!r.validFrom || r.validFrom <= day) &&
            (!r.validTo || r.validTo >= day),
        );
        for (const r of rules) raw.push(...cut(teacherId, day, r, 'WEEKLY', tz));
      }
      const seen = new Set<string>();
      raw = raw.filter((s) => {
        if (seen.has(s.startTime)) return false;
        seen.add(s.startTime);
        return true;
      });
      for (const s of raw) {
        if (!input.includePast && s.startAt.getTime() <= input.now.getTime()) continue;
        const booked = input.bookedCounts?.get(slotKey(teacherId, s.startAt)) ?? 0;
        const available = Math.max(0, s.capacity - booked);
        if (!input.includeFull && available === 0) continue;
        out.push({ ...s, booked, available });
      }
    }
  }
  return out.sort((a, b) => a.startAt.getTime() - b.startAt.getTime() || a.teacherId.localeCompare(b.teacherId));
}

/** Number of slots a PTM event produces per teacher. */
export function ptmSlotsPerTeacher(p: Pick<PtmRule, 'startTime' | 'endTime' | 'slotMinutes'>): number {
  const len = Math.max(5, Math.floor(p.slotMinutes));
  return Math.max(0, Math.floor((hhmmToMinutes(p.endTime) - hhmmToMinutes(p.startTime)) / len));
}

// ── Rules ────────────────────────────────────────────────────────────────────

/** A guardian/student may cancel or reschedule until `cutoffHours` before the start. */
export function canFamilyChange(startAt: Date, now: Date, cutoffHours: number): boolean {
  return startAt.getTime() - now.getTime() >= cutoffHours * 3_600_000;
}

/** Booking window: not in the past, not further ahead than `windowDays`. */
export function withinBookingWindow(startAt: Date, now: Date, windowDays: number): boolean {
  const ahead = startAt.getTime() - now.getTime();
  return ahead > 0 && ahead <= windowDays * 86_400_000 + 86_400_000; // + the rest of the last day
}

export type ReminderKind = '24h' | '1h';

/**
 * Which reminders are due now. 24h: inside the last 24 hours but more than one
 * hour away, and only when the booking was made more than 24h ahead (a late
 * booking already got its confirmation). 1h: inside the last hour.
 */
export function remindersDue(
  a: { status: string; startAt: Date; createdAt: Date; reminder24SentAt: Date | null; reminder1SentAt: Date | null },
  now: Date,
): ReminderKind[] {
  if (a.status !== 'CONFIRMED') return [];
  const ahead = a.startAt.getTime() - now.getTime();
  if (ahead <= 0) return [];
  const out: ReminderKind[] = [];
  const bookedAhead = a.startAt.getTime() - a.createdAt.getTime();
  if (!a.reminder24SentAt && ahead <= 24 * 3_600_000 && ahead > 3_600_000 && bookedAhead > 24 * 3_600_000) out.push('24h');
  if (!a.reminder1SentAt && ahead <= 3_600_000) out.push('1h');
  return out;
}

// ── .ics ─────────────────────────────────────────────────────────────────────

function icsEscape(v: string): string {
  return v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

function icsDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

/** Folds a content line at 75 characters (RFC 5545 §3.1). */
function fold(line: string): string {
  if (line.length <= 75) return line;
  const parts: string[] = [];
  let rest = line;
  parts.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 0) {
    parts.push(` ${rest.slice(0, 74)}`);
    rest = rest.slice(74);
  }
  return parts.join('\r\n');
}

export function buildIcs(e: {
  uid: string;
  startAt: Date;
  endAt: Date;
  summary: string;
  description?: string | null;
  location?: string | null;
  url?: string | null;
  cancelled?: boolean;
  now?: Date;
}): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PeopleNIT SMS//Appointments//EN',
    'CALSCALE:GREGORIAN',
    `METHOD:${e.cancelled ? 'CANCEL' : 'PUBLISH'}`,
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${icsDate(e.now ?? new Date())}`,
    `DTSTART:${icsDate(e.startAt)}`,
    `DTEND:${icsDate(e.endAt)}`,
    `SUMMARY:${icsEscape(e.summary)}`,
  ];
  if (e.description) lines.push(`DESCRIPTION:${icsEscape(e.description)}`);
  if (e.location) lines.push(`LOCATION:${icsEscape(e.location)}`);
  if (e.url) lines.push(`URL:${e.url.replace(/[\r\n]/g, '')}`);
  lines.push(`STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`);
  if (!e.cancelled) {
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', 'TRIGGER:-PT1H', 'END:VALARM');
  }
  lines.push('END:VEVENT', 'END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

// ── Display ──────────────────────────────────────────────────────────────────

export function formatDateEn(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(instant);
}

export function formatDateBn(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('bn-BD', { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(instant);
}

export function formatTimeEn(instant: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: '2-digit', hour12: true }).format(instant);
}
