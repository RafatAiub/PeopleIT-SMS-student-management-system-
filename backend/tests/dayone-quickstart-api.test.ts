import request from 'supertest';
import app from '../src/app';
import { QUICK_START_TEMPLATES } from '../src/modules/saas/quickStart.templates';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Day 1 in 10 minutes — POST/GET /api/v1/saas/quick-start through HTTP.
// Template per type, idempotency, no duplicate classes, tenant isolation,
// non-admins refused.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

describe('Day 1 quick start API', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  let c: InstitutionFixture;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const post = (f: InstitutionFixture, body: Record<string, unknown>, role: Role = 'ADMIN') =>
    request(app).post('/api/v1/saas/quick-start').set(auth(f, role)).send(body);

  const classNames = async (f: InstitutionFixture) =>
    (await prisma.class.findMany({ where: { branch: { institutionId: f.institutionId } }, select: { name: true } })).map((x) => x.name).sort();

  beforeAll(async () => {
    a = await createTestInstitution('d1a');
    b = await createTestInstitution('d1b');
    c = await createTestInstitution('d1c');
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b, c]) {
      const where = { institutionId: f.institutionId };
      await prisma.subjectOffering.deleteMany({ where }).catch(() => {});
      await prisma.subject.deleteMany({ where }).catch(() => {});
      await prisma.academicYear.deleteMany({ where }).catch(() => {});
      await prisma.onboardingProgress.deleteMany({ where }).catch(() => {});
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  }, 60_000);

  it('non-admins are refused (GET and POST)', async () => {
    for (const role of ['TEACHER', 'ACCOUNTANT', 'STUDENT', 'GUARDIAN', 'LIBRARIAN'] as Role[]) {
      expect((await post(a, { template: 'school_primary' }, role)).status).toBe(403);
      expect((await request(app).get('/api/v1/saas/quick-start').set(auth(a, role))).status).toBe(403);
    }
    expect(await classNames(a)).toEqual([]);
  });

  it('rejects an unknown template', async () => {
    expect((await post(a, { template: 'university' })).status).toBe(422);
  });

  it('GET lists the templates and the empty counts', async () => {
    const res = await request(app).get('/api/v1/saas/quick-start').set(auth(a, 'ADMIN'));
    expect(res.status).toBe(200);
    const keys = (res.body.data.templates as { key: string }[]).map((t) => t.key);
    expect(keys).toEqual(expect.arrayContaining(['school_primary', 'school_high', 'school_full', 'madrasa_alia', 'madrasa_qawmi', 'coaching']));
    expect(res.body.data.counts).toMatchObject({ classes: 0, sections: 0, subjects: 0, feeHeads: 0, academicYears: 0 });
    expect(res.body.data.session.label).toMatch(/^\d{4}$/);
  });

  it('school template seeds classes, sections, subjects, offerings, fee heads and a session', async () => {
    const tpl = QUICK_START_TEMPLATES.school_primary;
    const res = await post(a, { template: 'school_primary', tuitionAmount: 800 });
    expect(res.status).toBe(200);
    expect(res.body.data.created).toMatchObject({
      classes: tpl.classes.length,
      sections: tpl.classes.length * tpl.sections.length,
      subjects: tpl.subjects.length,
      feeHeads: tpl.feeHeads.length,
    });
    expect(res.body.data.created.sessionYear).toMatch(/^\d{4}$/);
    expect(await classNames(a)).toEqual([...tpl.classes].sort());
    expect(await prisma.section.count({ where: { class: { branch: { institutionId: a.institutionId } } } })).toBe(tpl.classes.length * tpl.sections.length);
    expect(await prisma.subjectOffering.count({ where: { institutionId: a.institutionId } })).toBeGreaterThan(0);
    const tuition = await prisma.feeCategory.findFirst({ where: { institutionId: a.institutionId, name: tpl.feeHeads.find((f) => f.tuition)!.name } });
    expect(Number(tuition?.amount)).toBe(800);
    expect(tuition?.nameBn).toBeTruthy();
    const years = await prisma.academicYear.findMany({ where: { institutionId: a.institutionId } });
    expect(years).toHaveLength(1);
    expect(years[0].isCurrent).toBe(true);
    const inst = await prisma.institution.findUnique({ where: { id: a.institutionId }, select: { institutionType: true } });
    expect(inst?.institutionType).toBe('PRIMARY');
  });

  it('is idempotent: a second run creates nothing new', async () => {
    const before = await prisma.class.count({ where: { branch: { institutionId: a.institutionId } } });
    const res = await post(a, { template: 'school_primary' });
    expect(res.status).toBe(200);
    expect(res.body.data.created).toMatchObject({ classes: 0, sections: 0, subjects: 0, feeHeads: 0, offerings: 0, sessionYear: null });
    expect(await prisma.class.count({ where: { branch: { institutionId: a.institutionId } } })).toBe(before);
    expect(await prisma.feeCategory.count({ where: { institutionId: a.institutionId } })).toBe(QUICK_START_TEMPLATES.school_primary.feeHeads.length);
    expect(await prisma.academicYear.count({ where: { institutionId: a.institutionId } })).toBe(1);
  });

  it('two runs at once still never duplicate classes', async () => {
    const [r1, r2] = await Promise.all([post(a, { template: 'school_full' }), post(a, { template: 'school_full' })]);
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    const names = await classNames(a);
    expect(new Set(names.map((n) => n.toLowerCase())).size).toBe(names.length);
    expect(names).toEqual([...QUICK_START_TEMPLATES.school_full.classes].sort());
  });

  it('keeps a school’s own classes and never adds a same-named one', async () => {
    const branch = await prisma.branch.create({ data: { institutionId: b.institutionId, name: 'Main Campus' } });
    await prisma.class.create({ data: { branchId: branch.id, name: 'ssc batch', level: 1 } });
    await prisma.feeCategory.create({ data: { institutionId: b.institutionId, name: 'Monthly Fee', amount: 1500, frequency: 'MONTHLY' } });
    const res = await post(b, { template: 'coaching', tuitionAmount: 999 });
    expect(res.status).toBe(200);
    expect(res.body.data.skipped.classes).toEqual(['SSC Batch']);
    expect(res.body.data.skipped.feeHeads).toEqual(['Monthly Fee']);
    expect(await classNames(b)).toEqual(['Admission Batch', 'HSC Batch', 'ssc batch']);
    // the existing class is untouched: no sections were added to it
    expect(await prisma.section.count({ where: { class: { name: 'ssc batch', branch: { institutionId: b.institutionId } } } })).toBe(0);
    // the existing fee head keeps its own amount
    const fee = await prisma.feeCategory.findMany({ where: { institutionId: b.institutionId, name: 'Monthly Fee' } });
    expect(fee).toHaveLength(1);
    expect(Number(fee[0].amount)).toBe(1500);
    // new classes go into the existing branch
    expect(await prisma.branch.count({ where: { institutionId: b.institutionId } })).toBe(1);
    const inst = await prisma.institution.findUnique({ where: { id: b.institutionId }, select: { institutionType: true } });
    expect(inst?.institutionType).toBe('COACHING');
    // coaching template switches on Coaching mode (once; an admin's own choice is kept)
    expect(res.body.data.modulesOn).toEqual(['coaching']);
    const mods = await request(app).get('/api/v1/institution/modules').set(auth(b, 'ADMIN'));
    expect(mods.body.data.enabled.coaching).toBe(true);
    expect((await post(b, { template: 'coaching' })).body.data.modulesOn).toEqual([]);
    // a school template never touches it
    expect((await post(a, { template: 'school_full' })).body.data.modulesOn).toEqual([]);
  });

  it('tenant isolation: one school’s data never counts for or leaks into another', async () => {
    // c has nothing; a and b have classes. c's run must create the full madrasa set.
    const tpl = QUICK_START_TEMPLATES.madrasa_alia;
    const res = await post(c, { template: 'madrasa_alia' });
    expect(res.status).toBe(200);
    expect(res.body.data.created.classes).toBe(tpl.classes.length);
    expect(res.body.data.created.subjects).toBe(tpl.subjects.length); // 'Bangla' in a does not count for c
    expect(await classNames(c)).toEqual([...tpl.classes].sort());
    // a and b are unchanged by c's run
    expect(await classNames(a)).toEqual([...QUICK_START_TEMPLATES.school_full.classes].sort());
    expect(await classNames(b)).toEqual(['Admission Batch', 'HSC Batch', 'ssc batch']);
    // an admin cannot point the run at another school with a header: the header
    // is ignored, the run lands on c's own data (already complete, so a no-op)
    const before = await classNames(a);
    const spoof = await request(app).post('/api/v1/saas/quick-start').set(auth(c, 'ADMIN')).set('X-Institution-Id', a.institutionId).send({ template: 'madrasa_alia' });
    expect([200, 403]).toContain(spoof.status);
    expect(await classNames(a)).toEqual(before);
    expect(await classNames(c)).toEqual([...tpl.classes].sort());
  });

  it('the setup checklist ticks the seeded steps and points at students next', async () => {
    const res = await request(app).get('/api/v1/saas/onboarding').set(auth(c, 'ADMIN'));
    expect(res.status).toBe(200);
    const items = res.body.data.items as { key: string; done: boolean }[];
    for (const k of ['classes', 'sections', 'subjects', 'fee_heads', 'academic_year']) {
      expect(items.find((i) => i.key === k)?.done).toBe(true);
    }
    expect(items.slice(0, 3).map((i) => i.key)).toEqual(['classes', 'sections', 'students']);
  });

  it('GET reports the counts and the suggested template after seeding', async () => {
    const res = await request(app).get('/api/v1/saas/quick-start').set(auth(c, 'ADMIN'));
    expect(res.status).toBe(200);
    expect(res.body.data.suggestedTemplate).toBe('madrasa_alia');
    expect(res.body.data.counts.classes).toBe(QUICK_START_TEMPLATES.madrasa_alia.classes.length);
    expect(res.body.data.counts).toHaveProperty('attendance');
    expect(res.body.data.counts).toHaveProperty('payments');
  });
});
