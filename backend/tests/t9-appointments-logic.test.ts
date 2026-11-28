import {
  buildIcs,
  canFamilyChange,
  dateKeyIn,
  generateSlots,
  hhmmIn,
  ptmSlotsPerTeacher,
  remindersDue,
  safeTimeZone,
  slotKey,
  weekdayOf,
  withinBookingWindow,
  zonedToUtc,
  type PtmRule,
  type SlotInput,
  type WeeklyRule,
} from '../src/modules/appointments/appointments.logic';

// =============================================================================
// T9 appointments — pure logic: time zones, slot generation, cut-off,
// reminder windows, .ics. No DB.
// =============================================================================

const TZ = 'Asia/Dhaka';
const SUNDAY = '2026-12-06'; // a Sunday
const rule = (over: Partial<WeeklyRule> = {}): WeeklyRule => ({
  id: 'r1',
  teacherId: 't1',
  dayOfWeek: 0,
  startTime: '10:00',
  endTime: '11:00',
  slotMinutes: 15,
  capacity: 1,
  mode: 'IN_PERSON',
  location: 'Room 3',
  meetingUrl: null,
  validFrom: null,
  validTo: null,
  active: true,
  ...over,
});
const ptm = (over: Partial<PtmRule> = {}): PtmRule => ({
  id: 'p1',
  date: SUNDAY,
  startTime: '09:00',
  endTime: '10:00',
  slotMinutes: 10,
  capacity: 1,
  mode: 'IN_PERSON',
  location: 'Hall',
  meetingUrl: null,
  teacherIds: ['t1'],
  active: true,
  ...over,
});
const base = (over: Partial<SlotInput> = {}): SlotInput => ({
  teacherIds: ['t1'],
  from: SUNDAY,
  to: SUNDAY,
  rules: [rule()],
  ptm: [],
  exceptions: new Set(),
  holidays: new Set(),
  blockHolidays: true,
  timeZone: TZ,
  now: new Date('2026-12-01T00:00:00Z'),
  ...over,
});

describe('T9 time zones (Asia/Dhaka default)', () => {
  it('converts school-local time to UTC and back', () => {
    expect(zonedToUtc(SUNDAY, '10:00', TZ).toISOString()).toBe('2026-12-06T04:00:00.000Z');
    expect(zonedToUtc(SUNDAY, '00:30', TZ).toISOString()).toBe('2026-12-05T18:30:00.000Z');
    expect(dateKeyIn(new Date('2026-12-05T20:00:00Z'), TZ)).toBe('2026-12-06'); // already Sunday in Dhaka
    expect(hhmmIn(new Date('2026-12-06T04:15:00Z'), TZ)).toBe('10:15');
    expect(weekdayOf(SUNDAY)).toBe(0);
  });

  it('handles a DST zone and falls back to Dhaka for an unknown zone', () => {
    expect(zonedToUtc('2026-03-08', '10:00', 'America/New_York').toISOString()).toBe('2026-03-08T14:00:00.000Z'); // EDT
    expect(zonedToUtc('2026-03-07', '10:00', 'America/New_York').toISOString()).toBe('2026-03-07T15:00:00.000Z'); // EST
    expect(safeTimeZone('Not/AZone')).toBe(TZ);
    expect(safeTimeZone(null)).toBe(TZ);
  });
});

describe('T9 slot generation', () => {
  it('cuts a weekly rule into slots in school-local time', () => {
    const slots = generateSlots(base());
    expect(slots.map((s) => s.startTime)).toEqual(['10:00', '10:15', '10:30', '10:45']);
    expect(slots[0].startAt.toISOString()).toBe('2026-12-06T04:00:00.000Z');
    expect(slots[0].endAt.toISOString()).toBe('2026-12-06T04:15:00.000Z');
    expect(slots[0]).toMatchObject({ dateKey: SUNDAY, source: 'WEEKLY', location: 'Room 3', capacity: 1, available: 1 });
  });

  it('drops a trailing partial slot and repeats weekly only on the right weekday', () => {
    const slots = generateSlots(base({ rules: [rule({ endTime: '10:40' })], to: '2026-12-13' }));
    expect(slots.filter((s) => s.dateKey === SUNDAY).map((s) => s.startTime)).toEqual(['10:00', '10:15']);
    expect([...new Set(slots.map((s) => s.dateKey))]).toEqual([SUNDAY, '2026-12-13']);
  });

  it('respects validFrom/validTo and inactive rules', () => {
    expect(generateSlots(base({ rules: [rule({ validFrom: '2026-12-07' })] }))).toHaveLength(0);
    expect(generateSlots(base({ rules: [rule({ validTo: '2026-12-05' })] }))).toHaveLength(0);
    expect(generateSlots(base({ rules: [rule({ active: false })] }))).toHaveLength(0);
  });

  it('a teacher exception blocks the whole day, including a PTM day', () => {
    expect(generateSlots(base({ exceptions: new Set([`t1:${SUNDAY}`]) }))).toHaveLength(0);
    expect(generateSlots(base({ ptm: [ptm()], exceptions: new Set([`t1:${SUNDAY}`]) }))).toHaveLength(0);
    // Another teacher's exception does not matter.
    expect(generateSlots(base({ exceptions: new Set([`t2:${SUNDAY}`]) }))).toHaveLength(4);
  });

  it('school holidays block weekly slots (unless switched off) but not PTM days', () => {
    expect(generateSlots(base({ holidays: new Set([SUNDAY]) }))).toHaveLength(0);
    expect(generateSlots(base({ holidays: new Set([SUNDAY]), blockHolidays: false }))).toHaveLength(4);
    const p = generateSlots(base({ holidays: new Set([SUNDAY]), ptm: [ptm()] }));
    expect(p).toHaveLength(6);
    expect(p.every((s) => s.source === 'PTM')).toBe(true);
  });

  it('a PTM day replaces weekly availability for participating teachers only', () => {
    const slots = generateSlots(base({ teacherIds: ['t1', 't2'], rules: [rule(), rule({ id: 'r2', teacherId: 't2' })], ptm: [ptm()] }));
    expect(slots.filter((s) => s.teacherId === 't1').every((s) => s.source === 'PTM')).toBe(true);
    expect(slots.filter((s) => s.teacherId === 't1')).toHaveLength(6);
    expect(slots.filter((s) => s.teacherId === 't2').every((s) => s.source === 'WEEKLY')).toBe(true);
    expect(ptmSlotsPerTeacher(ptm())).toBe(6);
  });

  it('removes past and full slots, and never duplicates overlapping rules', () => {
    const now = new Date('2026-12-06T04:20:00Z'); // 10:20 Dhaka
    expect(generateSlots(base({ now })).map((s) => s.startTime)).toEqual(['10:30', '10:45']);
    const booked = new Map([[slotKey('t1', new Date('2026-12-06T04:30:00Z')), 1]]);
    expect(generateSlots(base({ now, bookedCounts: booked })).map((s) => s.startTime)).toEqual(['10:45']);
    const staff = generateSlots(base({ now, bookedCounts: booked, includeFull: true, includePast: true }));
    expect(staff).toHaveLength(4);
    expect(staff.find((s) => s.startTime === '10:30')).toMatchObject({ booked: 1, available: 0 });
    expect(generateSlots(base({ rules: [rule(), rule({ id: 'r2', startTime: '10:30', endTime: '11:30' })] })).map((s) => s.startTime)).toEqual([
      '10:00',
      '10:15',
      '10:30',
      '10:45',
      '11:00',
      '11:15',
    ]);
  });

  it('capacity > 1 keeps a slot open until it is full', () => {
    const k = slotKey('t1', new Date('2026-12-06T04:00:00Z'));
    const s = generateSlots(base({ rules: [rule({ capacity: 3 })], bookedCounts: new Map([[k, 2]]) }));
    expect(s[0]).toMatchObject({ capacity: 3, booked: 2, available: 1 });
  });
});

describe('T9 rules', () => {
  const start = new Date('2026-12-06T04:00:00Z');
  it('cancel/reschedule cut-off', () => {
    expect(canFamilyChange(start, new Date('2026-12-05T16:00:00Z'), 12)).toBe(true); // exactly 12h
    expect(canFamilyChange(start, new Date('2026-12-05T16:00:01Z'), 12)).toBe(false);
    expect(canFamilyChange(start, new Date('2026-12-06T03:59:00Z'), 0)).toBe(true);
  });

  it('booking window', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(withinBookingWindow(start, now, 30)).toBe(true);
    expect(withinBookingWindow(start, now, 2)).toBe(false);
    expect(withinBookingWindow(new Date('2026-11-30T00:00:00Z'), now, 30)).toBe(false);
  });

  it('reminder windows: 24h only for early bookings, 1h always, never twice', () => {
    const appt = { status: 'CONFIRMED', startAt: start, createdAt: new Date('2026-12-01T00:00:00Z'), reminder24SentAt: null, reminder1SentAt: null };
    expect(remindersDue(appt, new Date('2026-12-05T03:00:00Z'))).toEqual([]); // 25h before
    expect(remindersDue(appt, new Date('2026-12-05T05:00:00Z'))).toEqual(['24h']);
    expect(remindersDue({ ...appt, reminder24SentAt: new Date() }, new Date('2026-12-05T05:00:00Z'))).toEqual([]);
    expect(remindersDue({ ...appt, reminder24SentAt: new Date() }, new Date('2026-12-06T03:30:00Z'))).toEqual(['1h']);
    expect(remindersDue({ ...appt, reminder1SentAt: new Date(), reminder24SentAt: new Date() }, new Date('2026-12-06T03:30:00Z'))).toEqual([]);
    // Booked 5 hours ahead: no 24h reminder (the confirmation covers it).
    expect(remindersDue({ ...appt, createdAt: new Date('2026-12-05T23:00:00Z') }, new Date('2026-12-06T00:00:00Z'))).toEqual([]);
    expect(remindersDue({ ...appt, status: 'PENDING' }, new Date('2026-12-06T03:30:00Z'))).toEqual([]);
    expect(remindersDue(appt, new Date('2026-12-06T04:00:00Z'))).toEqual([]); // started
  });
});

describe('T9 .ics', () => {
  it('builds an RFC 5545 event with escaping, folding and CRLF', () => {
    const ics = buildIcs({
      uid: 'abc@peoplenit-sms',
      startAt: new Date('2026-12-06T04:00:00Z'),
      endAt: new Date('2026-12-06T04:15:00Z'),
      summary: 'Meeting; Ayesha, Class 5',
      description: 'Line one\nLine two',
      location: 'Room 3',
      now: new Date('2026-12-01T00:00:00Z'),
    });
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain('DTSTART:20261206T040000Z\r\n');
    expect(ics).toContain('DTEND:20261206T041500Z\r\n');
    expect(ics).toContain('SUMMARY:Meeting\\; Ayesha\\, Class 5');
    expect(ics).toContain('DESCRIPTION:Line one\\nLine two');
    expect(ics).toContain('BEGIN:VALARM');
    expect(ics.split('\r\n').every((l) => l.length <= 75)).toBe(true);
    const long = buildIcs({ uid: 'x', startAt: new Date(), endAt: new Date(), summary: 'A'.repeat(200) });
    expect(long.split('\r\n').every((l) => l.length <= 75)).toBe(true);
    expect(long).toContain('\r\n A');
    expect(buildIcs({ uid: 'x', startAt: new Date(), endAt: new Date(), summary: 's', cancelled: true })).toContain('STATUS:CANCELLED');
  });
});
