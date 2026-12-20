import request from 'supertest';
import app from '../src/app';
import { SYSTEM_DEFAULTS } from '../src/modules/permissions/permissions.catalog';
import { cleanupInstitution, createTestInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Admit cards + seat plans — API against a real Postgres.
//   cd backend && set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_admitcard&& npx jest --runInBand tests/admitcard-api.test.ts
// =============================================================================

const API = '/api/v1/admit-cards';

function binary(req: request.Test) {
  return req.buffer(true).parse((res, cb) => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  });
}

interface School {
  f: InstitutionFixture;
  examId: string;
  class6: string;
  class8: string;
  sec6A: string;
  students6: string[];
  students8: string[];
}

async function seedSchool(label: string): Promise<School> {
  const f = await createTestInstitution(label);
  const branch = await prisma.branch.create({ data: { institutionId: f.institutionId, name: 'Main' } });
  const c6 = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 6', level: 6 } });
  const c8 = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 8', level: 8 } });
  const s6 = await prisma.section.create({ data: { classId: c6.id, name: 'A' } });
  const s8 = await prisma.section.create({ data: { classId: c8.id, name: 'A' } });
  const mk = async (classId: string, sectionId: string, n: number, tag: string) => {
    const ids: string[] = [];
    for (let i = 1; i <= n; i++) {
      const s = await prisma.student.create({
        data: { institutionId: f.institutionId, studentId: `${tag}-${i}-${f.slug}`, firstName: i === 1 && tag === 'S6' ? 'রহিম' : `${tag}`, lastName: `No${i}`, classId, sectionId, rollNumber: String(i) },
      });
      ids.push(s.id);
    }
    return ids;
  };
  const students6 = await mk(c6.id, s6.id, 4, 'S6');
  const students8 = await mk(c8.id, s8.id, 4, 'S8');
  const exam = await prisma.exam.create({ data: { institutionId: f.institutionId, name: 'Half Yearly 2026', classes: { create: [{ classId: c6.id }, { classId: c8.id }] } } });
  const subject = await prisma.subject.create({ data: { institutionId: f.institutionId, name: `Bangla ${f.slug}`, nameBn: 'বাংলা' } });
  await prisma.examTimetable.create({
    data: { institutionId: f.institutionId, examId: exam.id, classId: c6.id, subjectId: subject.id, totalMarks: 100, passingMarks: 33, date: new Date('2026-07-01'), startTime: '10:00', endTime: '13:00' },
  });
  return { f, examId: exam.id, class6: c6.id, class8: c8.id, sec6A: s6.id, students6, students8 };
}

async function cleanupSchool(s: School) {
  const id = s.f.institutionId;
  await prisma.seatPlan.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await prisma.examRoom.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await prisma.studentFeeStatus.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await prisma.feeDuesSettings.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await prisma.examTimetable.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await prisma.exam.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await prisma.subject.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await cleanupInstitution(s.f);
}

describe('Admit cards + seat plans API', () => {
  let a: School;
  let b: School;
  const tok = (s: School, role: 'ADMIN' | 'TEACHER' | 'STUDENT' | 'ACCOUNTANT') => `Bearer ${s.f.usersByRole[role].token}`;

  beforeAll(async () => {
    a = await seedSchool('admitcard-a');
    b = await seedSchool('admitcard-b');
  }, 60_000);

  afterAll(async () => {
    await cleanupSchool(a);
    await cleanupSchool(b);
    await disconnectFixtures();
  }, 60_000);

  describe('rooms', () => {
    it('admin creates a room; capacity = rows x benches x seats; duplicate name → 409', async () => {
      const r = await request(app).post(`${API}/rooms`).set('Authorization', tok(a, 'ADMIN')).send({ name: 'Room 101', rows: 1, benchesPerRow: 2, seatsPerBench: 2 });
      expect(r.status).toBe(201);
      expect(r.body.data.capacity).toBe(4);
      const dup = await request(app).post(`${API}/rooms`).set('Authorization', tok(a, 'ADMIN')).send({ name: 'Room 101', rows: 1, benchesPerRow: 1, seatsPerBench: 1 });
      expect(dup.status).toBe(409);
    });

    it('teachers can list rooms but not create them; students are refused', async () => {
      expect((await request(app).get(`${API}/rooms`).set('Authorization', tok(a, 'TEACHER'))).status).toBe(200);
      expect((await request(app).post(`${API}/rooms`).set('Authorization', tok(a, 'TEACHER')).send({ name: 'X', rows: 1, benchesPerRow: 1, seatsPerBench: 1 })).status).toBe(403);
      expect((await request(app).get(`${API}/rooms`).set('Authorization', tok(a, 'STUDENT'))).status).toBe(403);
    });

    it("another school cannot see, edit or delete school A's room (tenant isolation)", async () => {
      const list = await request(app).get(`${API}/rooms`).set('Authorization', tok(b, 'ADMIN'));
      expect(list.body.data).toEqual([]);
      const room = await prisma.examRoom.findFirstOrThrow({ where: { institutionId: a.f.institutionId } });
      expect((await request(app).put(`${API}/rooms/${room.id}`).set('Authorization', tok(b, 'ADMIN')).send({ name: 'Hijack', rows: 1, benchesPerRow: 1, seatsPerBench: 1 })).status).toBe(404);
      expect((await request(app).delete(`${API}/rooms/${room.id}`).set('Authorization', tok(b, 'ADMIN'))).status).toBe(404);
    });
  });

  describe('seat plan', () => {
    it('refuses when the rooms are too small (capacity overflow) and saves nothing', async () => {
      const r = await request(app).post(`${API}/exams/${a.examId}/seat-plan`).set('Authorization', tok(a, 'ADMIN')).send({ mixClasses: false });
      expect(r.status).toBe(400);
      expect(r.body.message).toMatch(/hold 4 seats but 8 students/);
      expect(await prisma.seatPlan.count({ where: { examId: a.examId } })).toBe(0);
    });

    it('mixes two classes per bench and stores one seat per student', async () => {
      await request(app).post(`${API}/rooms`).set('Authorization', tok(a, 'ADMIN')).send({ name: 'Room 102', rows: 1, benchesPerRow: 2, seatsPerBench: 2 });
      const r = await request(app).post(`${API}/exams/${a.examId}/seat-plan`).set('Authorization', tok(a, 'ADMIN')).send({ mixClasses: true });
      expect(r.status).toBe(201);
      expect(r.body.data.total).toBe(8);
      expect(r.body.data.sameClassBenches).toBe(0);
      for (const room of r.body.data.rooms) {
        const benches = new Map<string, string[]>();
        for (const s of room.seats) benches.set(`${s.row}-${s.bench}`, [...(benches.get(`${s.row}-${s.bench}`) ?? []), s.student.className]);
        for (const classes of benches.values()) expect(classes.sort()).toEqual(['Class 6', 'Class 8']);
      }
      expect(r.body.data.rooms[0].summary.map((x: { rolls: string }) => x.rolls)).toEqual(['1-2', '1-2']);
    });

    describe('manual move and swap', () => {
      const seatOf = async (studentId: string) =>
        prisma.seatAssignment.findFirstOrThrow({ where: { studentId, seatPlan: { examId: a.examId } }, select: { roomId: true, seatNo: true, row: true, bench: true, seat: true } });

      it('moving onto a taken seat swaps the two students', async () => {
        const x = await seatOf(a.students6[1]);
        const y = await seatOf(a.students8[2]);
        const r = await request(app)
          .put(`${API}/exams/${a.examId}/seat-plan/move`)
          .set('Authorization', tok(a, 'ADMIN'))
          .send({ studentId: a.students6[1], roomId: y.roomId, seatNo: y.seatNo });
        expect(r.status).toBe(200);
        expect(await seatOf(a.students6[1])).toEqual(y);
        expect(await seatOf(a.students8[2])).toEqual(x);
        expect(r.body.data.total).toBe(8);
      });

      it('moving onto an empty seat frees the old one and sets row / bench / seat', async () => {
        const room = await request(app).post(`${API}/rooms`).set('Authorization', tok(a, 'ADMIN')).send({ name: 'Room 103', rows: 2, benchesPerRow: 1, seatsPerBench: 2 });
        expect(room.status).toBe(201);
        const r = await request(app)
          .put(`${API}/exams/${a.examId}/seat-plan/move`)
          .set('Authorization', tok(a, 'ADMIN'))
          .send({ studentId: a.students8[0], roomId: room.body.data.id, seatNo: 3 });
        expect(r.status).toBe(200);
        expect(await seatOf(a.students8[0])).toEqual({ roomId: room.body.data.id, seatNo: 3, row: 2, bench: 1, seat: 1 });
        expect(r.body.data.rooms.map((x: { name: string }) => x.name)).toContain('Room 103');
      });

      it('refuses a seat outside the room, a student not in the plan, teachers, and other schools', async () => {
        const room = await prisma.examRoom.findFirstOrThrow({ where: { institutionId: a.f.institutionId, name: 'Room 103' } });
        const send = (token: string, body: object, examId = a.examId) => request(app).put(`${API}/exams/${examId}/seat-plan/move`).set('Authorization', token).send(body);
        expect((await send(tok(a, 'ADMIN'), { studentId: a.students6[0], roomId: room.id, seatNo: 5 })).status).toBe(400);
        expect((await send(tok(a, 'ADMIN'), { studentId: b.students6[0], roomId: room.id, seatNo: 1 })).status).toBe(404);
        expect((await send(tok(a, 'TEACHER'), { studentId: a.students6[0], roomId: room.id, seatNo: 1 })).status).toBe(403);
        const bRoom = await request(app).post(`${API}/rooms`).set('Authorization', tok(b, 'ADMIN')).send({ name: 'B Hall', rows: 1, benchesPerRow: 1, seatsPerBench: 2 });
        expect((await send(tok(a, 'ADMIN'), { studentId: a.students6[0], roomId: bRoom.body.data.id, seatNo: 1 })).status).toBe(404);
        expect((await send(tok(b, 'ADMIN'), { studentId: a.students6[0], roomId: room.id, seatNo: 1 })).status).toBe(404);
      });
    });

    it('a room used by a plan cannot be deleted', async () => {
      const room = await prisma.examRoom.findFirstOrThrow({ where: { institutionId: a.f.institutionId, name: 'Room 101' } });
      const r = await request(app).delete(`${API}/rooms/${room.id}`).set('Authorization', tok(a, 'ADMIN'));
      expect(r.status).toBe(409);
    });

    it('room list and door sheet PDFs return application/pdf (teacher may print)', async () => {
      for (const type of ['list', 'door']) {
        const r = await binary(request(app).get(`${API}/exams/${a.examId}/seat-plan/pdf`).query({ type }).set('Authorization', tok(a, 'TEACHER')));
        expect(r.status).toBe(200);
        expect(r.headers['content-type']).toBe('application/pdf');
        expect((r.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');
      }
    });

    it("another school cannot read or regenerate school A's plan", async () => {
      expect((await request(app).get(`${API}/exams/${a.examId}/seat-plan`).set('Authorization', tok(b, 'ADMIN'))).status).toBe(404);
      expect((await request(app).post(`${API}/exams/${a.examId}/seat-plan`).set('Authorization', tok(b, 'ADMIN')).send({})).status).toBe(404);
    });
  });

  describe('admit cards', () => {
    it('returns a PDF with 2 and 4 cards per page (Bangla name + routine)', async () => {
      for (const perPage of ['2', '4']) {
        const r = await binary(request(app).get(`${API}/exams/${a.examId}/pdf`).query({ classId: a.class6, perPage }).set('Authorization', tok(a, 'ADMIN')));
        expect(r.status).toBe(200);
        expect(r.headers['content-type']).toBe('application/pdf');
        expect(r.headers['x-admit-card-skipped']).toBe('0');
        expect((r.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');
      }
    });

    it('prints in English only, Bangla only or both; refuses another language', async () => {
      for (const lang of ['en', 'bn', 'both']) {
        const r = await binary(request(app).get(`${API}/exams/${a.examId}/pdf`).query({ classId: a.class6, lang }).set('Authorization', tok(a, 'ADMIN')));
        expect(r.status).toBe(200);
        expect((r.body as Buffer).subarray(0, 5).toString('ascii')).toBe('%PDF-');
      }
      const bad = await request(app).get(`${API}/exams/${a.examId}/pdf`).query({ classId: a.class6, lang: 'fr' }).set('Authorization', tok(a, 'ADMIN'));
      expect(bad.status).toBe(422); // validation error
    });

    it('lists candidates with their seat', async () => {
      const r = await request(app).get(`${API}/exams/${a.examId}/students`).query({ classId: a.class6 }).set('Authorization', tok(a, 'ADMIN'));
      expect(r.status).toBe(200);
      expect(r.body.data).toHaveLength(4);
      expect(r.body.data[0]).toMatchObject({ roll: '1', blocked: false });
      expect(r.body.data[0].seat).toMatch(/Room 10[12], seat \d+/);
    });

    describe('fee restriction (blockAdmitCard)', () => {
      beforeAll(async () => {
        await prisma.feeDuesSettings.create({ data: { institutionId: a.f.institutionId, blockAdmitCard: true } });
        await prisma.studentFeeStatus.create({ data: { institutionId: a.f.institutionId, studentId: a.students6[0], manualState: 'BLOCKED', manualReason: 'test' } });
      });

      it('marks the restricted student with a reason', async () => {
        const r = await request(app).get(`${API}/exams/${a.examId}/students`).query({ classId: a.class6 }).set('Authorization', tok(a, 'ADMIN'));
        const blocked = r.body.data.filter((s: { blocked: boolean }) => s.blocked);
        expect(blocked).toHaveLength(1);
        expect(blocked[0].id).toBe(a.students6[0]);
        expect(blocked[0].blockedReason).toMatch(/unpaid fees/);
      });

      it('leaves the restricted student out of a class print (header counts them)', async () => {
        const r = await binary(request(app).get(`${API}/exams/${a.examId}/pdf`).query({ classId: a.class6 }).set('Authorization', tok(a, 'ADMIN')));
        expect(r.status).toBe(200);
        expect(r.headers['x-admit-card-skipped']).toBe('1');
      });

      it('refuses with 403 FEE_RESTRICTED when only the restricted student is asked for', async () => {
        const r = await request(app).get(`${API}/exams/${a.examId}/pdf`).query({ studentIds: a.students6[0] }).set('Authorization', tok(a, 'ADMIN'));
        expect(r.status).toBe(403);
        expect(r.body.code).toBe('FEE_RESTRICTED');
        expect(r.body.message).toMatch(/admit card/i);
      });
    });

    it("another school cannot print school A's admit cards (tenant isolation)", async () => {
      const r = await request(app).get(`${API}/exams/${a.examId}/pdf`).set('Authorization', tok(b, 'ADMIN'));
      expect(r.status).toBe(404);
      // Chosen students of another school are simply not found.
      const r2 = await request(app).get(`${API}/exams/${b.examId}/pdf`).query({ studentIds: a.students8.join(',') }).set('Authorization', tok(b, 'ADMIN'));
      expect(r2.status).toBe(400);
    });
  });

  describe('permissions', () => {
    it('accountants have no admit-card right by default (PERMISSION_DENIED)', async () => {
      const r = await request(app).get(`${API}/rooms`).set('Authorization', tok(a, 'ACCOUNTANT'));
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('PERMISSION_DENIED');
    });

    it('a teacher grid without admitCards export cannot print', async () => {
      const rights = { ...SYSTEM_DEFAULTS.TEACHER, admitCards: ['view'] };
      const put = await request(app).put('/api/v1/permissions/roles/built-in/TEACHER').set('Authorization', tok(a, 'ADMIN')).send({ rights });
      expect(put.status).toBe(200);
      const r = await request(app).get(`${API}/exams/${a.examId}/seat-plan/pdf`).set('Authorization', tok(a, 'TEACHER'));
      expect(r.status).toBe(403);
      expect(r.body).toMatchObject({ code: 'PERMISSION_DENIED', feature: 'admitCards', action: 'export' });
      expect((await request(app).get(`${API}/rooms`).set('Authorization', tok(a, 'TEACHER'))).status).toBe(200);
    });

    it('the module switch turns the API off', async () => {
      const put = await request(app).put('/api/v1/institution/modules').set('Authorization', tok(b, 'ADMIN')).send({ modules: { admit_cards: false } });
      expect(put.status).toBe(200);
      const r = await request(app).get(`${API}/rooms`).set('Authorization', tok(b, 'ADMIN'));
      expect(r.status).toBe(403);
      expect(r.body.code).toBe('MODULE_DISABLED');
    });
  });
});
