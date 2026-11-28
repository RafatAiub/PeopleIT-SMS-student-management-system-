import request from 'supertest';
import jwt from 'jsonwebtoken';
import { UserRole } from '@prisma/client';
import app from '../src/app';
import { env } from '../src/config/env';
import { runAppointmentReminders } from '../src/modules/appointments/appointments.reminders';
import { addDays, dateKeyIn, weekdayOf, zonedToUtc } from '../src/modules/appointments/appointments.logic';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// T9 parent–teacher appointments — API + DB on a real Postgres copy
// (email/SMS never leave the process: NODE_ENV=test skips the queue).
//   DATABASE_URL=…/sms_track_t9 npx jest --runInBand tests/t9-appointments.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];
const TZ = 'Asia/Dhaka';
const sign = (userId: string, institutionId: string, role: UserRole, email: string) =>
  jwt.sign({ sub: userId, institutionId, role, email }, env.JWT_ACCESS_SECRET, { expiresIn: '1h' });

describe('T9 parent–teacher appointments', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let secA: string;
  let t1: string; // class teacher of section A (fixture TEACHER user)
  let t2: string; // teaches Math in section A (timetable)
  let t2Token: string;
  let t3: string; // teaches nobody in section A
  let s1: string; // fixture student, guardian-linked
  const extra: Array<{ userId: string; token: string; studentId: string; guardianId: string }> = [];
  let bTeacher: string;

  const today = dateKeyIn(new Date(), TZ);
  const D1 = addDays(today, 3);
  const DOW = weekdayOf(D1);
  const at = (day: string, hhmm: string) => zonedToUtc(day, hhmm, TZ).toISOString();

  const tok = (f: InstitutionFixture, role: Role) => f.usersByRole[role].token;
  const call = (method: 'get' | 'post' | 'put' | 'delete', path: string, token: string, body?: object) => {
    const r = request(app)[method](`/api/v1/appointments${path}`).set({ Authorization: `Bearer ${token}` });
    return body ? r.send(body) : r;
  };
  const setModule = async (f: InstitutionFixture, on: boolean) => {
    const res = await request(app).put('/api/v1/institution/modules').set({ Authorization: `Bearer ${tok(f, 'ADMIN')}` }).send({ modules: { appointments: on } });
    expect(res.status).toBe(200);
  };
  const waitForNotification = async (userId: string, type: string, min = 1) => {
    let n = 0;
    for (let i = 0; i < 30; i++) {
      n = await prisma.notification.count({ where: { recipientUserId: userId, type } });
      if (n >= min) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    return n;
  };
  const makeTeacher = async (f: InstitutionFixture, label: string) => {
    const user = await prisma.user.create({
      data: { institutionId: f.institutionId, email: `${label}.${f.slug}@test.local`, passwordHash: 'x', role: 'TEACHER', firstName: label, lastName: 'Teacher' },
    });
    const t = await prisma.teacher.create({ data: { userId: user.id } });
    return { teacherId: t.id, token: sign(user.id, f.institutionId, 'TEACHER', user.email) };
  };

  beforeAll(async () => {
    a = await createTestInstitution('t9-a');
    b = await createTestInstitution('t9-b');
    const branch = await prisma.branch.create({ data: { institutionId: a.institutionId, name: 'Main' } });
    const cls = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 5', level: 5 } });
    t1 = (await prisma.teacher.create({ data: { userId: a.usersByRole.TEACHER.userId } })).id;
    secA = (await prisma.section.create({ data: { classId: cls.id, name: 'A', classTeacherId: t1 } })).id;
    const secB = (await prisma.section.create({ data: { classId: cls.id, name: 'B' } })).id;
    const T2 = await makeTeacher(a, 'math');
    t2 = T2.teacherId;
    t2Token = T2.token;
    t3 = (await makeTeacher(a, 'other')).teacherId;
    await prisma.timetableSlot.create({
      data: { institutionId: a.institutionId, branchId: branch.id, dayOfWeek: 'SUNDAY', startTime: '09:00', endTime: '09:45', className: 'Class 5', sectionName: 'A', subject: 'Math', teacherId: t2 },
    });
    await prisma.timetableSlot.create({
      data: { institutionId: a.institutionId, branchId: branch.id, dayOfWeek: 'SUNDAY', startTime: '10:00', endTime: '10:45', className: 'Class 5', sectionName: 'B', subject: 'Art', teacherId: t3 },
    });
    s1 = a.studentId;
    await prisma.student.update({ where: { id: s1 }, data: { classId: cls.id, sectionId: secA, branchId: branch.id, firstName: 'Ayesha', lastName: 'Rahman' } });
    // Four more families in section A (concurrency test).
    for (let i = 0; i < 4; i++) {
      const st = await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `X${i}-${a.slug}`, firstName: `Kid${i}`, lastName: 'X', classId: cls.id, sectionId: secA, branchId: branch.id } });
      const u = await prisma.user.create({ data: { institutionId: a.institutionId, email: `g${i}.${a.slug}@test.local`, passwordHash: 'x', role: 'GUARDIAN', firstName: `Parent${i}`, lastName: 'X' } });
      const g = await prisma.guardian.create({ data: { institutionId: a.institutionId, userId: u.id, relationship: 'MOTHER', firstName: `Parent${i}`, lastName: 'X', phone: '01700000000' } });
      await prisma.guardianStudent.create({ data: { guardianId: g.id, studentId: st.id, isPrimary: true } });
      extra.push({ userId: u.id, token: sign(u.id, a.institutionId, 'GUARDIAN', u.email), studentId: st.id, guardianId: g.id });
    }
    void secB;
    bTeacher = (await makeTeacher(b, 'bteacher')).teacherId;
  }, 120_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.appointment.deleteMany({ where }).catch(() => undefined);
      await prisma.appointmentPtmEvent.deleteMany({ where }).catch(() => undefined);
      await prisma.appointmentException.deleteMany({ where }).catch(() => undefined);
      await prisma.appointmentAvailability.deleteMany({ where }).catch(() => undefined);
      await prisma.appointmentSettings.deleteMany({ where }).catch(() => undefined);
      await prisma.holiday.deleteMany({ where }).catch(() => undefined);
      await prisma.guardianStudent.deleteMany({ where: { guardian: { institutionId: f.institutionId } } }).catch(() => undefined);
      await prisma.timetableSlot.deleteMany({ where }).catch(() => undefined);
      await prisma.section.updateMany({ where: { class: { branch: { institutionId: f.institutionId } } }, data: { classTeacherId: null } }).catch(() => undefined);
      await prisma.teacher.deleteMany({ where: { user: { institutionId: f.institutionId } } }).catch(() => undefined);
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  it('module switched off → 403 MODULE_DISABLED for staff and families', async () => {
    await setModule(a, false);
    for (const [path, token] of [
      ['/settings', tok(a, 'ADMIN')],
      ['/my-teachers', tok(a, 'GUARDIAN')],
      ['/bookings/mine', tok(a, 'STUDENT')],
    ] as const) {
      const res = await call('get', path, token);
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('MODULE_DISABLED');
    }
    await setModule(a, true);
    expect((await call('get', '/settings', tok(a, 'ADMIN'))).status).toBe(200);
  });

  it('settings: defaults, admin-only writes, families cannot read staff settings', async () => {
    const s = await call('get', '/settings', tok(a, 'TEACHER'));
    expect(s.body.data).toMatchObject({ autoConfirm: true, cancelCutoffHours: 12, allowGuardians: true, allowStudents: false, notifySms: false, timeZone: TZ });
    expect((await call('put', '/settings', tok(a, 'TEACHER'), { autoConfirm: false })).status).toBe(403);
    expect((await call('get', '/settings', tok(a, 'GUARDIAN'))).status).toBe(403);
    expect((await call('put', '/settings', tok(a, 'ADMIN'), { cancelCutoffHours: 999 })).status).toBe(422);
    const saved = await call('put', '/settings', tok(a, 'ADMIN'), { cancelCutoffHours: 6 });
    expect(saved.status).toBe(200);
    expect(saved.body.data.cancelCutoffHours).toBe(6);
    const audit = await prisma.auditLog.findFirst({ where: { institutionId: a.institutionId, action: 'APPOINTMENT_SETTINGS_UPDATED' } });
    expect(audit).toMatchObject({ userId: a.usersByRole.ADMIN.userId, resource: 'appointments.settings' });
  });

  it('availability: teachers manage their own; admins manage any teacher', async () => {
    const own = await call('post', '/availability', tok(a, 'TEACHER'), { dayOfWeek: DOW, startTime: '10:00', endTime: '11:00', slotMinutes: 15, location: 'Room 5' });
    expect(own.status).toBe(201);
    expect(own.body.data.teacherId).toBe(t1);
    expect((await call('post', '/availability', tok(a, 'TEACHER'), { teacherId: t2, dayOfWeek: DOW, startTime: '10:00', endTime: '11:00' })).status).toBe(403);
    expect((await call('post', '/availability', tok(a, 'TEACHER'), { dayOfWeek: DOW, startTime: '11:00', endTime: '10:00' })).status).toBe(422);
    expect((await call('post', '/availability', tok(a, 'TEACHER'), { dayOfWeek: DOW, startTime: '10:00', endTime: '11:00', mode: 'ONLINE', meetingUrl: 'http://x' })).status).toBe(422);
    const byAdmin = await call('post', '/availability', tok(a, 'ADMIN'), { teacherId: t2, dayOfWeek: DOW, startTime: '12:00', endTime: '12:30', slotMinutes: 15, mode: 'ONLINE', meetingUrl: 'https://meet.example.com/abc' });
    expect(byAdmin.status).toBe(201);
    await call('post', '/availability', tok(a, 'ADMIN'), { teacherId: t3, dayOfWeek: DOW, startTime: '10:00', endTime: '11:00' });
    // A teacher cannot edit someone else's rule.
    expect((await call('put', `/availability/${byAdmin.body.data.id}`, tok(a, 'TEACHER'), { capacity: 2 })).status).toBe(403);
    expect((await call('get', '/availability', tok(a, 'TEACHER'))).body.data.rules).toHaveLength(1);
    expect((await call('post', '/availability', tok(a, 'GUARDIAN'), { dayOfWeek: DOW, startTime: '10:00', endTime: '11:00' })).status).toBe(403);
  });

  it("guardians see only their own child's class + subject teachers and their slots", async () => {
    const mine = await call('get', '/my-teachers', tok(a, 'GUARDIAN'));
    expect(mine.status).toBe(200);
    expect(mine.body.data.canBook).toBe(true);
    const child = mine.body.data.children.find((c: { student: { id: string } }) => c.student.id === s1);
    expect(child.teachers.map((t: { id: string }) => t.id).sort()).toEqual([t1, t2].sort());
    expect(child.teachers[0]).toMatchObject({ id: t1, isClassTeacher: true });
    expect(child.teachers.find((t: { id: string }) => t.id === t2).subjects).toEqual(['Math']);

    const slots = await call('get', `/slots?teacherId=${t1}&studentId=${s1}&from=${D1}&to=${D1}`, tok(a, 'GUARDIAN'));
    expect(slots.status).toBe(200);
    expect(slots.body.data.slots.map((s: { startTime: string }) => s.startTime)).toEqual(['10:00', '10:15', '10:30', '10:45']);
    expect(slots.body.data.slots[0].startAt).toBe(at(D1, '10:00'));
    expect((await call('get', `/slots?teacherId=${t3}&studentId=${s1}`, tok(a, 'GUARDIAN'))).status).toBe(403);
    expect((await call('get', `/slots?teacherId=${t1}&studentId=${extra[0].studentId}`, tok(a, 'GUARDIAN'))).status).toBe(404);
    // Students may not book by default.
    expect((await call('get', `/slots?teacherId=${t1}&studentId=${s1}`, tok(a, 'STUDENT'))).status).toBe(403);
  });

  let bookingId: string;

  it("books a slot (auto-confirmed), once per teacher per day, only the child's own teachers", async () => {
    const res = await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: s1, teacherId: t1, startAt: at(D1, '10:15'), reason: 'Maths progress', note: 'Prefer Bangla' });
    expect(res.status).toBe(201);
    expect(res.body.data).toMatchObject({ status: 'CONFIRMED', date: D1, startTime: '10:15', endTime: '10:30', location: 'Room 5', canChange: true });
    bookingId = res.body.data.id;
    const row = await prisma.appointment.findUnique({ where: { id: bookingId } });
    expect(row).toMatchObject({ guardianId: a.guardianId, bookedByUserId: a.usersByRole.GUARDIAN.userId, dateKey: D1 });

    expect((await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: s1, teacherId: t1, startAt: at(D1, '10:45') })).status).toBe(409);
    expect((await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: s1, teacherId: t3, startAt: at(D1, '10:00') })).status).toBe(403);
    expect((await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: extra[0].studentId, teacherId: t1, startAt: at(D1, '10:00') })).status).toBe(404);
    expect((await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: s1, teacherId: t2, startAt: at(D1, '12:07') })).status).toBe(409); // not a slot
    expect((await call('post', '/bookings', tok(a, 'TEACHER'), { studentId: s1, teacherId: t1, startAt: at(D1, '10:00') })).status).toBe(403);
    // The booked slot is gone for everyone else.
    const slots = await call('get', `/slots?teacherId=${t1}&studentId=${extra[0].studentId}&from=${D1}&to=${D1}`, extra[0].token);
    expect(slots.body.data.slots.map((s: { startTime: string }) => s.startTime)).toEqual(['10:00', '10:30', '10:45']);

    expect(await waitForNotification(a.usersByRole.GUARDIAN.userId, 'APPOINTMENT_CONFIRMED')).toBe(1);
    expect(await waitForNotification(a.usersByRole.TEACHER.userId, 'APPOINTMENT_BOOKED')).toBe(1);
  });

  it('concurrent bookings of the same slot never double-book', async () => {
    const results = await Promise.all(
      extra.map((g) => call('post', '/bookings', g.token, { studentId: g.studentId, teacherId: t2, startAt: at(D1, '12:00') })),
    );
    const codes = results.map((r) => r.status).sort();
    expect(codes).toEqual([201, 409, 409, 409]);
    expect(await prisma.appointment.count({ where: { teacherId: t2, startAt: new Date(at(D1, '12:00')), status: { in: ['PENDING', 'CONFIRMED'] } } })).toBe(1);
    const winner = results.find((r) => r.status === 201)!;
    expect(winner.body.data.mode).toBe('ONLINE');
    expect(winner.body.data.meetingUrl).toBe('https://meet.example.com/abc');
  });

  it('staff see their day; teachers only their own; private notes never reach families', async () => {
    const day = await call('get', `/bookings?from=${D1}&to=${D1}`, tok(a, 'TEACHER'));
    expect(day.status).toBe(200);
    expect(day.body.data.bookings).toHaveLength(1);
    expect(day.body.data.bookings[0]).toMatchObject({ id: bookingId, student: { firstName: 'Ayesha', sectionName: 'A' }, guardian: { name: 'Test Guardian' } });
    expect((await call('get', `/bookings?teacherId=${t2}`, tok(a, 'TEACHER'))).status).toBe(403);
    const all = await call('get', `/bookings?from=${D1}&to=${D1}`, tok(a, 'ADMIN'));
    expect(all.body.data.bookings).toHaveLength(2);

    expect((await call('put', `/bookings/${bookingId}/notes`, tok(a, 'TEACHER'), { staffNote: 'Struggles with fractions' })).status).toBe(200);
    expect((await call('put', `/bookings/${bookingId}/notes`, tok(a, 'GUARDIAN'), { staffNote: 'x' })).status).toBe(403);
    const mine = await call('get', '/bookings/mine', tok(a, 'GUARDIAN'));
    expect(mine.body.data.upcoming.map((x: { id: string }) => x.id)).toEqual([bookingId]);
    expect(JSON.stringify(mine.body.data)).not.toContain('fractions');
    expect(mine.body.data.upcoming[0].teacher.name).toBe('Test TEACHER');
  });

  it('downloads an .ics calendar file (owner only)', async () => {
    const res = await call('get', `/bookings/${bookingId}/ics`, tok(a, 'GUARDIAN'));
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/calendar');
    expect(res.headers['content-disposition']).toContain(`appointment-${D1}.ics`);
    expect(res.text).toContain('BEGIN:VCALENDAR');
    expect(res.text).toContain(`UID:${bookingId}@peoplenit-sms`);
    expect((await call('get', `/bookings/${bookingId}/ics`, extra[0].token)).status).toBe(404);
    expect((await call('get', `/bookings/${bookingId}/ics`, t2Token)).status).toBe(404);
  });

  it('cancel cut-off applies to families, not to staff', async () => {
    await call('put', '/settings', tok(a, 'ADMIN'), { cancelCutoffHours: 168 });
    const late = await call('post', `/bookings/${bookingId}/cancel`, tok(a, 'GUARDIAN'), { reason: 'Busy' });
    expect(late.status).toBe(400);
    expect((await call('post', `/bookings/${bookingId}/reschedule`, tok(a, 'GUARDIAN'), { startAt: at(D1, '10:30') })).status).toBe(400);
    expect((await call('get', '/bookings/mine', tok(a, 'GUARDIAN'))).body.data.upcoming[0].canChange).toBe(false);

    await call('put', '/settings', tok(a, 'ADMIN'), { cancelCutoffHours: 1 });
    // Reschedule within the same day: the old booking does not count against the once-a-day rule.
    const moved = await call('post', `/bookings/${bookingId}/reschedule`, tok(a, 'GUARDIAN'), { startAt: at(D1, '10:45') });
    expect(moved.status).toBe(200);
    expect(moved.body.data).toMatchObject({ startTime: '10:45', rescheduledFromId: bookingId, status: 'CONFIRMED' });
    expect((await prisma.appointment.findUnique({ where: { id: bookingId } }))!.status).toBe('CANCELLED');
    bookingId = moved.body.data.id;

    const ok = await call('post', `/bookings/${bookingId}/cancel`, tok(a, 'GUARDIAN'), { reason: 'Travelling' });
    expect(ok.status).toBe(200);
    expect((await call('post', `/bookings/${bookingId}/cancel`, tok(a, 'GUARDIAN'), {})).status).toBe(400); // already cancelled
    expect(await waitForNotification(a.usersByRole.TEACHER.userId, 'APPOINTMENT_CANCELLED')).toBe(1);

    // Staff may cancel inside the cut-off.
    await call('put', '/settings', tok(a, 'ADMIN'), { cancelCutoffHours: 168 });
    const again = await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: s1, teacherId: t1, startAt: at(D1, '10:00') });
    expect(again.status).toBe(201);
    expect((await call('post', `/bookings/${again.body.data.id}/cancel`, tok(a, 'TEACHER'), { reason: 'Sick' })).status).toBe(200);
    expect(await waitForNotification(a.usersByRole.GUARDIAN.userId, 'APPOINTMENT_CANCELLED')).toBe(1);
    await call('put', '/settings', tok(a, 'ADMIN'), { cancelCutoffHours: 6 });
  });

  it('auto-confirm off: requests wait for the teacher, who accepts or declines', async () => {
    await call('put', '/settings', tok(a, 'ADMIN'), { autoConfirm: false });
    const req = await call('post', '/bookings', extra[1].token, { studentId: extra[1].studentId, teacherId: t1, startAt: at(D1, '10:30') });
    expect(req.status).toBe(201);
    expect(req.body.data.status).toBe('PENDING');
    expect((await call('post', `/bookings/${req.body.data.id}/decision`, t2Token, { decision: 'CONFIRM' })).status).toBe(404); // not t2's
    expect((await call('post', `/bookings/${req.body.data.id}/decision`, extra[1].token, { decision: 'CONFIRM' })).status).toBe(403);
    const yes = await call('post', `/bookings/${req.body.data.id}/decision`, tok(a, 'TEACHER'), { decision: 'CONFIRM' });
    expect(yes.body.data.status).toBe('CONFIRMED');
    expect((await call('post', `/bookings/${req.body.data.id}/decision`, tok(a, 'TEACHER'), { decision: 'DECLINE' })).status).toBe(400);
    expect(await waitForNotification(extra[1].userId, 'APPOINTMENT_CONFIRMED')).toBe(1);

    const req2 = await call('post', '/bookings', extra[2].token, { studentId: extra[2].studentId, teacherId: t1, startAt: at(D1, '10:00') });
    const no = await call('post', `/bookings/${req2.body.data.id}/decision`, tok(a, 'ADMIN'), { decision: 'DECLINE', reason: 'On duty' });
    expect(no.body.data.status).toBe('DECLINED');
    expect(await waitForNotification(extra[2].userId, 'APPOINTMENT_DECLINED')).toBe(1);
    await call('put', '/settings', tok(a, 'ADMIN'), { autoConfirm: true });
  });

  it('days off and school holidays remove slots; a PTM day adds them', async () => {
    const D8 = addDays(D1, 7);
    const off = await call('post', '/exceptions', tok(a, 'TEACHER'), { date: D8, reason: 'Training' });
    expect(off.status).toBe(201);
    const slotsFor = async (teacherId: string, day: string) =>
      (await call('get', `/slots?teacherId=${teacherId}&studentId=${s1}&from=${day}&to=${day}`, tok(a, 'GUARDIAN'))).body.data.slots as Array<{ startTime: string; source: string }>;
    expect(await slotsFor(t1, D8)).toHaveLength(0);
    expect(await slotsFor(t2, D8)).toHaveLength(2); // t2 not away

    await prisma.holiday.create({ data: { institutionId: a.institutionId, date: new Date(`${D8}T00:00:00Z`), title: 'Test holiday' } });
    expect(await slotsFor(t2, D8)).toHaveLength(0);

    const D2 = addDays(D1, 1); // no weekly rule that weekday
    expect(await slotsFor(t1, D2)).toHaveLength(0);
    expect((await call('post', '/ptm', tok(a, 'TEACHER'), { title: 'PTM', date: D2, startTime: '09:00', endTime: '10:00', teacherIds: [t1] })).status).toBe(403);
    expect((await call('post', '/ptm', tok(a, 'ADMIN'), { title: 'PTM', date: D2, startTime: '09:00', endTime: '10:00', teacherIds: [bTeacher] })).status).toBe(404);
    const ptm = await call('post', '/ptm', tok(a, 'ADMIN'), { title: 'December PTM', date: D2, startTime: '09:00', endTime: '10:00', slotMinutes: 10, location: 'Hall', teacherIds: [t1, t2] });
    expect(ptm.status).toBe(201);
    expect(ptm.body.data).toMatchObject({ slotsPerTeacher: 6, totalSlots: 12 });
    expect(await prisma.auditLog.count({ where: { institutionId: a.institutionId, action: 'APPOINTMENT_PTM_CREATED', resourceId: ptm.body.data.id } })).toBe(1);
    const p = await slotsFor(t1, D2);
    expect(p).toHaveLength(6);
    expect(p.every((s) => s.source === 'PTM')).toBe(true);
    const booked = await call('post', '/bookings', tok(a, 'GUARDIAN'), { studentId: s1, teacherId: t1, startAt: at(D2, '09:20') });
    expect(booked.status).toBe(201);
    expect((await prisma.appointment.findUnique({ where: { id: booked.body.data.id } }))!.ptmEventId).toBe(ptm.body.data.id);
    expect((await call('delete', `/ptm/${ptm.body.data.id}`, tok(a, 'ADMIN'))).status).toBe(409);
    const list = await call('get', '/ptm', tok(a, 'TEACHER'));
    expect(list.body.data[0].bookings).toBe(1);
  });

  it('outcome after the meeting, and meeting history on the student profile (staff only)', async () => {
    const past = await prisma.appointment.create({
      data: {
        institutionId: a.institutionId,
        teacherId: t1,
        studentId: s1,
        guardianId: a.guardianId,
        bookedByUserId: a.usersByRole.GUARDIAN.userId,
        startAt: new Date(Date.now() - 2 * 3_600_000),
        endAt: new Date(Date.now() - 2 * 3_600_000 + 900_000),
        dateKey: dateKeyIn(new Date(Date.now() - 2 * 3_600_000), TZ),
        status: 'CONFIRMED',
      },
    });
    const future = await prisma.appointment.findFirst({ where: { institutionId: a.institutionId, teacherId: t1, status: 'CONFIRMED', startAt: { gt: new Date() } } });
    expect((await call('post', `/bookings/${future!.id}/outcome`, tok(a, 'TEACHER'), { outcome: 'ATTENDED' })).status).toBe(400);
    const done = await call('post', `/bookings/${past.id}/outcome`, tok(a, 'TEACHER'), { outcome: 'ATTENDED', staffNote: 'Agreed a reading plan' });
    expect(done.status).toBe(200);
    expect((await prisma.appointment.findUnique({ where: { id: past.id } }))!.status).toBe('ATTENDED');
    expect((await call('post', `/bookings/${past.id}/outcome`, tok(a, 'ADMIN'), { outcome: 'NO_SHOW' })).body.data.status).toBe('NO_SHOW');

    const hist = await call('get', `/students/${s1}/history`, tok(a, 'ADMIN'));
    expect(hist.status).toBe(200);
    expect(hist.body.data.find((h: { id: string }) => h.id === past.id).staffNote).toBe('Agreed a reading plan');
    // t2 teaches the section: sees history, but not t1's private notes.
    const h2 = await call('get', `/students/${s1}/history`, t2Token);
    expect(h2.status).toBe(200);
    expect(h2.body.data.find((h: { id: string }) => h.id === past.id).staffNote).toBeNull();
    expect((await call('get', `/students/${s1}/history`, tok(a, 'GUARDIAN'))).status).toBe(403);
    const mine = await call('get', '/bookings/mine', tok(a, 'GUARDIAN'));
    expect(JSON.stringify(mine.body.data)).not.toContain('reading plan');
  });

  it('reminders 24h and 1h before are sent once (idempotent) and respect the switch', async () => {
    const g = extra[3];
    const mk = (startMs: number, createdMs: number) =>
      prisma.appointment.create({
        data: {
          institutionId: a.institutionId,
          teacherId: t3,
          studentId: g.studentId,
          guardianId: g.guardianId,
          bookedByUserId: g.userId,
          startAt: new Date(startMs),
          endAt: new Date(startMs + 900_000),
          dateKey: dateKeyIn(new Date(startMs), TZ),
          status: 'CONFIRMED',
          createdAt: new Date(createdMs),
        },
      });
    const now = Date.now();
    const soon = await mk(now + 30 * 60_000, now - 3 * 86_400_000);
    const tomorrow = await mk(now + 20 * 3_600_000, now - 3 * 86_400_000);

    const first = await runAppointmentReminders(new Date(now));
    expect(first.sent).toBe(2);
    const again = await runAppointmentReminders(new Date(now));
    expect(again.sent).toBe(0);
    expect(await waitForNotification(g.userId, 'APPOINTMENT_REMINDER', 2)).toBe(2);
    await new Promise((r) => setTimeout(r, 300));
    expect(await prisma.notification.count({ where: { recipientUserId: g.userId, type: 'APPOINTMENT_REMINDER' } })).toBe(2);
    const rows = await prisma.appointment.findMany({ where: { id: { in: [soon.id, tomorrow.id] } } });
    expect(rows.every((r) => r.reminder24SentAt)).toBe(true);
    expect(rows.find((r) => r.id === soon.id)!.reminder1SentAt).not.toBeNull();
    expect(rows.find((r) => r.id === tomorrow.id)!.reminder1SentAt).toBeNull();

    // Reminders switched off → claimed but not sent.
    await call('put', '/settings', tok(a, 'ADMIN'), { remindersEnabled: false });
    await mk(now + 40 * 60_000, now - 3 * 86_400_000);
    const off = await runAppointmentReminders(new Date(now));
    expect(off).toEqual({ sent: 0, skipped: 1 });
    await call('put', '/settings', tok(a, 'ADMIN'), { remindersEnabled: true });
  });

  it('is tenant-isolated', async () => {
    const rule = await prisma.appointmentAvailability.findFirst({ where: { institutionId: a.institutionId } });
    expect((await call('put', `/availability/${rule!.id}`, tok(b, 'ADMIN'), { capacity: 3 })).status).toBe(404);
    expect((await call('get', `/availability?teacherId=${t1}`, tok(b, 'ADMIN'))).status).toBe(404);
    expect((await call('get', `/slots?teacherId=${t1}`, tok(b, 'ADMIN'))).status).toBe(404);
    expect((await call('get', `/students/${s1}/history`, tok(b, 'ADMIN'))).status).toBe(404);
    const anyA = await prisma.appointment.findFirst({ where: { institutionId: a.institutionId } });
    expect((await call('post', `/bookings/${anyA!.id}/cancel`, tok(b, 'ADMIN'), {})).status).toBe(404);
    expect((await call('get', `/bookings/${anyA!.id}/ics`, tok(b, 'GUARDIAN'))).status).toBe(404);
    expect((await call('get', '/bookings', tok(b, 'ADMIN'))).body.data.bookings).toHaveLength(0);
    expect((await call('post', '/bookings', tok(b, 'GUARDIAN'), { studentId: s1, teacherId: t1, startAt: at(D1, '10:00') })).status).toBe(404);
    expect((await call('post', '/ptm', tok(b, 'ADMIN'), { title: 'x', date: D1, startTime: '09:00', endTime: '10:00', teacherIds: [t1] })).status).toBe(404);
  });
});
