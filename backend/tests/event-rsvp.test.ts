import request from 'supertest';
import app from '../src/app';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// event-rsvp: audience answers (Going / Maybe / Not going + headcount),
// capacity and deadline, volunteer slots under concurrency, staff list / CSV /
// reminder, and tenancy. Real Postgres (own test DB), run with:
//   SKIP_DOTENV=true DATABASE_URL=…/sms_test_event-rsvp \
//   node ../node_modules/jest/bin/jest.js --runInBand tests/event-rsvp.test.ts
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('event RSVP and volunteers', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let yearId: string;
  let eventId: string; // STUDENTS + GUARDIANS, capacity 3, one slot needing 1
  let slotId: string;

  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const api = {
    get: (f: InstitutionFixture, p: string, role: Role = 'ADMIN') => request(app).get(`/api/v1${p}`).set(auth(f, role)),
    post: (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') =>
      request(app).post(`/api/v1${p}`).set(auth(f, role)).send(body),
    put: (f: InstitutionFixture, p: string, body: object, role: Role = 'ADMIN') =>
      request(app).put(`/api/v1${p}`).set(auth(f, role)).send(body),
    del: (f: InstitutionFixture, p: string, role: Role = 'ADMIN') => request(app).delete(`/api/v1${p}`).set(auth(f, role)),
  };
  const answer = (f: InstitutionFixture, id: string, role: Role, body: object) => api.put(f, `/events/${id}/rsvp`, body, role);

  // Direct insert for cases the API (rightly) refuses to create, e.g. a past deadline.
  const rawEvent = (f: InstitutionFixture, ayId: string, data: Record<string, unknown>) =>
    prisma.event.create({
      data: {
        institutionId: f.institutionId,
        academicYearId: ayId,
        title: 'Raw event',
        startDate: new Date('2027-06-01T00:00:00.000Z'),
        endDate: new Date('2027-06-01T00:00:00.000Z'),
        audience: ['STUDENTS', 'GUARDIANS'],
        rsvpEnabled: true,
        ...data,
      },
    });

  beforeAll(async () => {
    a = await createTestInstitution('rsvp-a');
    b = await createTestInstitution('rsvp-b');
    const year = await prisma.academicYear.create({
      data: {
        institutionId: a.institutionId,
        label: '2026-28',
        startDate: new Date('2026-01-01T00:00:00.000Z'),
        endDate: new Date('2028-12-31T00:00:00.000Z'),
        isCurrent: true,
      },
    });
    yearId = year.id;

    const res = await api.post(a, '/events', {
      title: 'Annual Sports Day',
      academicYearId: yearId,
      startDate: '2027-06-01',
      audience: ['STUDENTS', 'GUARDIANS'],
      notify: false,
      rsvpEnabled: true,
      capacity: 3,
      volunteerSlots: [{ title: 'Snacks stall', needed: 1 }],
    });
    expect(res.status).toBe(201);
    eventId = res.body.data.id;
    expect(res.body.data.rsvpEnabled).toBe(true);
    expect(res.body.data.capacity).toBe(3);
    expect(res.body.data.volunteerSlots).toHaveLength(1);
    slotId = res.body.data.volunteerSlots[0].id;
  });

  afterAll(async () => {
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.event.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.academicYear.deleteMany({ where: { institutionId: f.institutionId } });
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  });

  it('refuses a user outside the audience with 403', async () => {
    const res = await answer(a, eventId, 'TEACHER', { answer: 'GOING' });
    expect(res.status).toBe(403);
    const staff = await answer(a, eventId, 'ACCOUNTANT', { answer: 'GOING' });
    expect(staff.status).toBe(403);
  });

  it('lets a student login answer for a guardians-only event (parents use the student login)', async () => {
    const ev = await rawEvent(a, yearId, { title: 'Parents meeting', audience: ['GUARDIANS'] });
    const res = await answer(a, ev.id, 'STUDENT', { answer: 'MAYBE', adults: 2 });
    expect(res.status).toBe(200);
    expect(res.body.data.answer).toBe('MAYBE');
    // …and the student can see that event in the calendar.
    const one = await api.get(a, `/events/${ev.id}`, 'STUDENT');
    expect(one.status).toBe(200);
    expect(one.body.data.rsvp.mine).toMatchObject({ answer: 'MAYBE', adults: 2, children: 0 });
  });

  it('refuses answers when RSVP is off or after the deadline (422)', async () => {
    const off = await rawEvent(a, yearId, { rsvpEnabled: false });
    expect((await answer(a, off.id, 'STUDENT', { answer: 'GOING' })).status).toBe(422);
    const late = await rawEvent(a, yearId, { rsvpDeadline: new Date(Date.now() - 60_000) });
    const res = await answer(a, late.id, 'STUDENT', { answer: 'GOING' });
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/closed/i);
  });

  it('validates the headcount (422)', async () => {
    expect((await answer(a, eventId, 'STUDENT', { answer: 'GOING', adults: 0, children: 0 })).status).toBe(422);
    expect((await answer(a, eventId, 'STUDENT', { answer: 'YES' })).status).toBe(422);
    expect((await answer(a, eventId, 'STUDENT', { answer: 'GOING', adults: 99 })).status).toBe(422);
  });

  it('enforces capacity on GOING headcount; NOT_GOING is always allowed; changing keeps one row', async () => {
    const first = await answer(a, eventId, 'STUDENT', { answer: 'GOING', adults: 2, children: 1 });
    expect(first.status).toBe(200);

    const full = await answer(a, eventId, 'GUARDIAN', { answer: 'GOING', adults: 1 });
    expect(full.status).toBe(422);
    expect(full.body.message).toMatch(/full/i);

    expect((await answer(a, eventId, 'GUARDIAN', { answer: 'NOT_GOING' })).status).toBe(200);

    // The same family changing its own answer doesn't count against itself.
    const change = await answer(a, eventId, 'STUDENT', { answer: 'GOING', adults: 1, children: 0 });
    expect(change.status).toBe(200);
    const rows = await prisma.eventRsvp.findMany({ where: { eventId, userId: a.studentUserId } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ answer: 'GOING', adults: 1, children: 0 });

    // Now 2 places are free again.
    expect((await answer(a, eventId, 'GUARDIAN', { answer: 'GOING', adults: 2 })).status).toBe(200);
    const mine = await api.get(a, `/events/${eventId}`, 'GUARDIAN');
    expect(mine.body.data.rsvp).toMatchObject({ mine: { answer: 'GOING', adults: 2 }, goingHeadcount: 3, full: true });
  });

  it('lets exactly one of two simultaneous signups take the last volunteer place', async () => {
    const [r1, r2] = await Promise.all([
      api.post(a, `/events/${eventId}/slots/${slotId}/signup`, {}, 'STUDENT'),
      api.post(a, `/events/${eventId}/slots/${slotId}/signup`, {}, 'GUARDIAN'),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 422]);
    const loser = r1.status === 422 ? r1 : r2;
    expect(loser.body.message).toMatch(/full/i);
    const slot = await prisma.eventVolunteerSlot.findUnique({ where: { id: slotId } });
    expect(slot?.filled).toBe(1);
    expect(await prisma.eventVolunteerSignup.count({ where: { slotId } })).toBe(1);
  });

  it('cancelling a signup frees the place', async () => {
    const signup = await prisma.eventVolunteerSignup.findFirstOrThrow({ where: { slotId } });
    const holder: Role = signup.userId === a.studentUserId ? 'STUDENT' : 'GUARDIAN';
    const other: Role = holder === 'STUDENT' ? 'GUARDIAN' : 'STUDENT';

    expect((await api.del(a, `/events/${eventId}/slots/${slotId}/signup`, holder)).status).toBe(200);
    expect((await prisma.eventVolunteerSlot.findUnique({ where: { id: slotId } }))?.filled).toBe(0);
    // Cancelling twice doesn't push filled below zero.
    expect((await api.del(a, `/events/${eventId}/slots/${slotId}/signup`, holder)).status).toBe(200);
    expect((await prisma.eventVolunteerSlot.findUnique({ where: { id: slotId } }))?.filled).toBe(0);

    expect((await api.post(a, `/events/${eventId}/slots/${slotId}/signup`, {}, other)).status).toBe(200);
    // Signing up again is harmless (no double count).
    expect((await api.post(a, `/events/${eventId}/slots/${slotId}/signup`, {}, other)).status).toBe(200);
    expect((await prisma.eventVolunteerSlot.findUnique({ where: { id: slotId } }))?.filled).toBe(1);

    const view = await api.get(a, `/events/${eventId}`, other);
    expect(view.body.data.volunteerSlots[0]).toMatchObject({ needed: 1, filled: 1, mine: true });
  });

  it('refuses a volunteer signup from outside the audience (403)', async () => {
    expect((await api.post(a, `/events/${eventId}/slots/${slotId}/signup`, {}, 'TEACHER')).status).toBe(403);
  });

  it('gives staff counts, a list and a CSV', async () => {
    const res = await api.get(a, `/events/${eventId}/rsvps`);
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.summary).toMatchObject({ going: 2, maybe: 0, notGoing: 0, adults: 3, children: 0, headcount: 3, capacity: 3 });
    expect(d.summary.noAnswer).toBe(0);
    expect(d.rows).toHaveLength(2);
    expect(d.slots[0]).toMatchObject({ title: 'Snacks stall', needed: 1, filled: 1 });
    expect(d.slots[0].volunteers).toHaveLength(1);

    const csv = await api.get(a, `/events/${eventId}/rsvps.csv`);
    expect(csv.status).toBe(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    const lines = csv.text.replace(/^\uFEFF/, '').trim().split('\n');
    expect(lines[0]).toMatch(/Name/);
    expect(lines).toHaveLength(3);

    // Answering is not managing: a teacher can't read the list.
    expect((await api.get(a, `/events/${eventId}/rsvps`, 'TEACHER')).status).toBe(403);
    expect((await api.get(a, `/events/${eventId}/rsvps`, 'STUDENT')).status).toBe(403);
  });

  it('sends a reminder only to audience members with no answer', async () => {
    const ev = await rawEvent(a, yearId, { title: 'Staff picnic', audience: ['TEACHERS', 'STAFF'] });
    expect((await answer(a, ev.id, 'TEACHER', { answer: 'GOING' })).status).toBe(200);
    const res = await api.post(a, `/events/${ev.id}/rsvp-reminder`, {});
    expect(res.status).toBe(200);
    // ACCOUNTANT, LIBRARIAN, TRANSPORT_OFFICER, MANAGEMENT have not answered.
    expect(res.body.data.sent).toBe(4);
    expect((await api.post(a, `/events/${eventId}/rsvp-reminder`, {})).body.data.sent).toBe(0);
    expect((await api.post(a, `/events/${ev.id}/rsvp-reminder`, {}, 'TEACHER')).status).toBe(403);
  });

  it("hides another school's event (404)", async () => {
    expect((await answer(b, eventId, 'STUDENT', { answer: 'GOING' })).status).toBe(404);
    expect((await api.get(b, `/events/${eventId}/rsvps`)).status).toBe(404);
    expect((await api.get(b, `/events/${eventId}/rsvps.csv`)).status).toBe(404);
    expect((await api.post(b, `/events/${eventId}/slots/${slotId}/signup`, {}, 'STUDENT')).status).toBe(404);
    expect((await api.post(b, `/events/${eventId}/rsvp-reminder`, {})).status).toBe(404);
    // A slot id from another event can't be used through this event.
    const other = await rawEvent(a, yearId, { title: 'Other' });
    expect((await api.post(a, `/events/${other.id}/slots/${slotId}/signup`, {}, 'STUDENT')).status).toBe(404);
  });

  it('updates slots on edit and refuses lowering "needed" below signups', async () => {
    const base = {
      title: 'Annual Sports Day',
      academicYearId: yearId,
      startDate: '2027-06-01',
      audience: ['STUDENTS', 'GUARDIANS'],
      rsvpEnabled: true,
      capacity: 3,
    };
    const bad = await api.put(a, `/events/${eventId}`, { ...base, volunteerSlots: [{ id: slotId, title: 'Snacks stall', needed: 0 }] });
    expect(bad.status).toBe(422);
    const ok = await api.put(a, `/events/${eventId}`, {
      ...base,
      volunteerSlots: [
        { id: slotId, title: 'Snacks', needed: 2 },
        { title: 'Clean-up', needed: 3 },
      ],
    });
    expect(ok.status).toBe(200);
    const slots = await prisma.eventVolunteerSlot.findMany({ where: { eventId }, orderBy: { createdAt: 'asc' } });
    expect(slots.map((s) => [s.title, s.needed, s.filled])).toEqual([
      ['Snacks', 2, 1],
      ['Clean-up', 3, 0],
    ]);

    // Fill the second place, then try to need only one.
    const holder = (await prisma.eventVolunteerSignup.findFirstOrThrow({ where: { slotId } })).userId;
    const other: Role = holder === a.studentUserId ? 'GUARDIAN' : 'STUDENT';
    expect((await api.post(a, `/events/${eventId}/slots/${slotId}/signup`, {}, other)).status).toBe(200);
    const lower = await api.put(a, `/events/${eventId}`, {
      ...base,
      volunteerSlots: [{ id: slotId, title: 'Snacks', needed: 1 }],
    });
    expect(lower.status).toBe(422);
    expect(await prisma.eventVolunteerSlot.count({ where: { eventId } })).toBe(2);

    // Leaving volunteerSlots out keeps them.
    expect((await api.put(a, `/events/${eventId}`, base)).status).toBe(200);
    expect(await prisma.eventVolunteerSlot.count({ where: { eventId } })).toBe(2);
  });
});
