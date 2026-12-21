import request from 'supertest';
import app from '../src/app';
import { env } from '../src/config/env';
import { getQrSecret } from '../src/modules/qr-checkin/qr.token';
import { admitVerifyUrl, parseAdmitToken, signAdmitToken, verifyAdmitToken } from '../src/modules/admit-cards/admitCard.token';
import { cleanupInstitution, createTestInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Admit card QR verify link (2026-12-21).
//   Token = <studentId>.<examId>.<sig>, sig = HMAC(QR_SECRET, "PA1|inst|student|exam").
//   cd backend && set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_admitqr&& npx jest --runInBand tests/admitcard-verify.test.ts
// =============================================================================

const SECRET = 'unit-test-secret-0123456789abcdef';

describe('admit card token (pure)', () => {
  const inst = 'inst_a_000000000000000001';
  const stu = 'cmstudent0000000000000001';
  const exam = 'cmexam000000000000000001x';

  it('round-trips: a signed token verifies for the same school', () => {
    const t = signAdmitToken(inst, stu, exam, SECRET);
    expect(verifyAdmitToken(t, inst, SECRET)).toEqual({ studentId: stu, examId: exam });
    expect(parseAdmitToken(t)).toEqual({ studentId: stu, examId: exam });
  });

  it('is URL-safe and short enough for a small printed QR', () => {
    const t = signAdmitToken(inst, stu, exam, SECRET);
    expect(t).toMatch(/^[A-Za-z0-9_.-]+$/);
    expect(t.length).toBeLessThanOrEqual(70);
  });

  it('rejects a token signed for another school (cross-school)', () => {
    const t = signAdmitToken(inst, stu, exam, SECRET);
    expect(verifyAdmitToken(t, 'inst_b_000000000000000002', SECRET)).toBeNull();
  });

  it('rejects tampered student, exam or signature', () => {
    const t = signAdmitToken(inst, stu, exam, SECRET);
    const [s, e, sig] = t.split('.');
    expect(verifyAdmitToken(`${s}x.${e}.${sig}`, inst, SECRET)).toBeNull();
    expect(verifyAdmitToken(`${s}.${e}x.${sig}`, inst, SECRET)).toBeNull();
    const flipped = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    expect(verifyAdmitToken(`${s}.${e}.${flipped}`, inst, SECRET)).toBeNull();
    expect(verifyAdmitToken(t, inst, 'another-secret-0123456789abcdef')).toBeNull();
  });

  it('rejects malformed tokens', () => {
    for (const bad of ['', 'abc', 'a.b', 'a.b.c.d', '..', `${stu}..sig`, 'PQ1.S.x.y']) {
      expect(parseAdmitToken(bad)).toBeNull();
      expect(verifyAdmitToken(bad, inst, SECRET)).toBeNull();
    }
  });

  it('refuses ids that would break the format', () => {
    expect(() => signAdmitToken(inst, 'a.b', exam, SECRET)).toThrow();
    expect(() => signAdmitToken(inst, stu, '', SECRET)).toThrow();
  });

  it('builds the verify URL on FRONTEND_URL', () => {
    expect(admitVerifyUrl('tok')).toBe(`${env.FRONTEND_URL}/verify/admit/tok`);
  });
});

// ── Public endpoint against a real Postgres ───────────────────────────────

const API = '/api/v1/admit-cards/verify';

interface School {
  f: InstitutionFixture;
  examId: string;
  studentId: string;
  inactiveId: string;
}

async function seedSchool(label: string): Promise<School> {
  const f = await createTestInstitution(label);
  const branch = await prisma.branch.create({ data: { institutionId: f.institutionId, name: 'Main' } });
  const c6 = await prisma.class.create({ data: { branchId: branch.id, name: 'Class 6', level: 6 } });
  const s6 = await prisma.section.create({ data: { classId: c6.id, name: 'A' } });
  const base = { institutionId: f.institutionId, classId: c6.id, sectionId: s6.id, phone: '01700000000', email: `kid.${f.slug}@test.local` };
  const st = await prisma.student.create({ data: { ...base, studentId: `V1-${f.slug}`, firstName: 'Rahim', lastName: 'Uddin', rollNumber: '7', avatarUrl: 'https://example.com/p.jpg' } });
  const off = await prisma.student.create({ data: { ...base, studentId: `V2-${f.slug}`, firstName: 'Karim', lastName: 'Ali', rollNumber: '8', status: 'INACTIVE' } });
  const exam = await prisma.exam.create({
    data: { institutionId: f.institutionId, name: 'Half Yearly 2026', startDate: new Date('2026-07-01'), endDate: new Date('2026-07-10'), classes: { create: [{ classId: c6.id }] } },
  });
  return { f, examId: exam.id, studentId: st.id, inactiveId: off.id };
}

async function cleanupSchool(s: School) {
  const id = s.f.institutionId;
  await prisma.exam.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
  await cleanupInstitution(s.f);
}

describe('GET /api/v1/admit-cards/verify/:token (public)', () => {
  let a: School;
  let b: School;
  const secret = () => getQrSecret();
  const tokenFor = (s: School, studentId = s.studentId, examId = s.examId) => signAdmitToken(s.f.institutionId, studentId, examId, secret());

  beforeAll(async () => {
    a = await seedSchool('admitverify-a');
    b = await seedSchool('admitverify-b');
  }, 60_000);

  afterAll(async () => {
    await cleanupSchool(a);
    await cleanupSchool(b);
    await disconnectFixtures();
  }, 60_000);

  it('works without logging in and returns only what an invigilator needs', async () => {
    const r = await request(app).get(`${API}/${tokenFor(a)}`);
    expect(r.status).toBe(200);
    const d = r.body.data;
    expect(Object.keys(d).sort()).toEqual(['exam', 'institution', 'status', 'student']);
    expect(Object.keys(d.institution).sort()).toEqual(['logoUrl', 'name']);
    expect(Object.keys(d.student).sort()).toEqual(['className', 'name', 'photoUrl', 'roll', 'sectionName']);
    expect(Object.keys(d.exam).sort()).toEqual(['endDate', 'name', 'startDate']);
    expect(d.status).toBe('VALID');
    expect(d.institution.name).toBe('Test Institution admitverify-a');
    expect(d.student).toEqual({ name: 'Rahim Uddin', photoUrl: 'https://example.com/p.jpg', className: 'Class 6', sectionName: 'A', roll: '7' });
    expect(d.exam.name).toBe('Half Yearly 2026');
    const raw = JSON.stringify(r.body);
    expect(raw).not.toContain('01700000000');
    expect(raw).not.toContain('@test.local');
    expect(raw).not.toContain(a.studentId);
    expect(raw).not.toContain(a.f.institutionId);
  });

  it('a signed-in user of another school gets the same public answer (no tenant leak either way)', async () => {
    const r = await request(app).get(`${API}/${tokenFor(a)}`).set('Authorization', `Bearer ${b.f.usersByRole.ADMIN.token}`);
    expect(r.status).toBe(200);
    expect(r.body.data.institution.name).toBe('Test Institution admitverify-a');
  });

  it('shows STUDENT_INACTIVE for an inactive student', async () => {
    const r = await request(app).get(`${API}/${tokenFor(a, a.inactiveId)}`);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('STUDENT_INACTIVE');
  });

  it('shows STUDENT_INACTIVE for a student moved to the trash', async () => {
    const trashed = await prisma.student.create({
      data: { institutionId: a.f.institutionId, studentId: `V3-${a.f.slug}`, firstName: 'Old', lastName: 'Kid', deletedAt: new Date() },
    });
    const r = await request(app).get(`${API}/${tokenFor(a, trashed.id)}`);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('STUDENT_INACTIVE');
  });

  it('shows EXAM_DELETED when the exam no longer exists', async () => {
    const gone = await prisma.exam.create({ data: { institutionId: a.f.institutionId, name: 'Cancelled' } });
    const t = tokenFor(a, a.studentId, gone.id);
    await prisma.exam.delete({ where: { id: gone.id } });
    const r = await request(app).get(`${API}/${t}`);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('EXAM_DELETED');
    expect(r.body.data.exam).toBeNull();
    expect(r.body.data.student.name).toBe('Rahim Uddin');
  });

  it("rejects school B's exam inside a token signed for school A's student (cross-school)", async () => {
    // Signed with A's key over B's exam: the signature is valid for A, but the exam is not A's.
    const r = await request(app).get(`${API}/${signAdmitToken(a.f.institutionId, a.studentId, b.examId, secret())}`);
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe('EXAM_DELETED');
    expect(r.body.data.exam).toBeNull();
  });

  it("rejects a token signed with school B's key for school A's student", async () => {
    const r = await request(app).get(`${API}/${signAdmitToken(b.f.institutionId, a.studentId, a.examId, secret())}`);
    expect(r.status).toBe(404);
    expect(r.body.data).toBeUndefined();
  });

  it('rejects a tampered token with 404 and no data', async () => {
    const [s, e, sig] = tokenFor(a).split('.');
    const swapped = await request(app).get(`${API}/${b.studentId}.${e}.${sig}`);
    expect(swapped.status).toBe(404);
    const flipped = sig.slice(0, -1) + (sig.endsWith('A') ? 'B' : 'A');
    expect((await request(app).get(`${API}/${s}.${e}.${flipped}`)).status).toBe(404);
  });

  it('rejects malformed tokens before touching the database', async () => {
    expect((await request(app).get(`${API}/not-a-token`)).status).toBe(422);
  });
});
