// =============================================================================
// AI fee recovery — prepare / review / send, on a real Postgres copy with the
// SMS gateway mocked (tests choose what sendSms() reports).
//   cd backend
//   set SKIP_DOTENV=true& set BACKGROUND_JOBS=false& set DATABASE_URL=postgresql://sms_user:sms_pass@localhost:5433/sms_test_ai_fee_recovery
//   node ../node_modules/jest/bin/jest.js --runInBand tests/ai-fee-recovery.test.ts
// =============================================================================

const smsStatus: { value: 'SENT' | 'SKIPPED' | 'FAILED' | 'THROW_AFTER_SEND' } = { value: 'SENT' };
const smsCalls: { to: string; text: string; opts: Record<string, unknown> }[] = [];
jest.mock('../src/utils/sms.service', () => {
  const actual = jest.requireActual('../src/utils/sms.service');
  return {
    __esModule: true,
    ...actual,
    sendSms: jest.fn(async (to: string, text: string, opts: Record<string, unknown>) => {
      smsCalls.push({ to, text, opts });
      // A little latency so two parallel approvals really overlap.
      await new Promise((r) => setTimeout(r, 30));
      const s = smsStatus.value;
      // money-fixes 16: the message went out, then something after it threw.
      if (s === 'THROW_AFTER_SEND') throw new Error('connection reset after the provider accepted the SMS');
      return {
        success: s === 'SENT',
        status: s,
        message: s === 'SKIPPED' ? 'INSUFFICIENT_CREDITS: the school has no SMS credits left' : 'mock',
        reason: s === 'SKIPPED' ? 'INSUFFICIENT_CREDITS' : undefined,
        to,
        segments: 1,
      };
    }),
  };
});
jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import request from 'supertest';
import app from '../src/app';
import { sendReminders } from '../src/modules/fee-dues/reminders.service';
import { approveRecovery, prepareRecovery } from '../src/modules/ai/feeRecovery.service';
import { runCoachingReminders } from '../src/modules/coaching/coaching.reminders';
import { addDays } from '../src/modules/coaching/coaching.logic';
import { dhakaDateKey } from '../src/modules/crm/crm.logic';
import { prisma, createTestInstitution, cleanupInstitution, disconnectFixtures, type InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180_000);

type Role = keyof InstitutionFixture['usersByRole'];
const DAY = 86_400_000;

describe('AI fee recovery', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const s: Record<string, string> = {};
  let tuition: string;
  let n = 0;

  const auth = (f: InstitutionFixture, role: Role = 'ADMIN') => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });
  const get = (f: InstitutionFixture, path: string, role: Role = 'ADMIN') => request(app).get(`/api/v1${path}`).set(auth(f, role));
  const post = (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).post(`/api/v1${path}`).set(auth(f, role)).send(body);
  const put = (f: InstitutionFixture, path: string, body: object, role: Role = 'ADMIN') => request(app).put(`/api/v1${path}`).set(auth(f, role)).send(body);
  const requester = (f: InstitutionFixture, role: Role = 'ACCOUNTANT') => ({ sub: f.usersByRole[role].userId, role });

  const mkStudent = async (key: string, first: string, guardianPhone: string | null | undefined, guardianKey?: string) => {
    const id = (await prisma.student.create({ data: { institutionId: a.institutionId, studentId: `FR-${key}-${a.slug}`.slice(0, 60), firstName: first, lastName: 'Test' } })).id;
    s[key] = id;
    if (guardianPhone !== undefined) {
      const gk = guardianKey ?? key;
      let g = await prisma.guardian.findFirst({ where: { institutionId: a.institutionId, firstName: `G-${gk}` } });
      if (!g) g = await prisma.guardian.create({ data: { institutionId: a.institutionId, firstName: `G-${gk}`, lastName: 'Parent', phone: guardianPhone ?? '', relationship: 'FATHER' } });
      await prisma.guardianStudent.create({ data: { guardianId: g.id, studentId: id, isPrimary: true } });
    }
    return id;
  };
  const mkInvoice = async (studentId: string, amount: number, daysAgo: number) => {
    n += 1;
    await prisma.invoice.create({
      data: {
        institutionId: a.institutionId, studentId, invoiceNo: `FR-${n}-${a.slug}`.slice(0, 60),
        totalAmount: amount, paidAmount: 0, dueAmount: amount, dueDate: new Date(Date.now() - daysAgo * DAY), status: 'UNPAID',
        items: { create: [{ feeCategoryId: tuition, description: 'Monthly fee', amount, netAmount: amount }] },
      },
    });
  };
  const drafts = () => prisma.aiDraft.findMany({ where: { institutionId: a.institutionId, feature: 'fee_recovery' }, orderBy: { createdAt: 'asc' } });
  const draftFor = async (studentKey: string) => (await drafts()).find((d) => d.entityId === s[studentKey])!;

  beforeAll(async () => {
    a = await createTestInstitution('feerec-a');
    b = await createTestInstitution('feerec-b');
    tuition = (await prisma.feeCategory.create({ data: { institutionId: a.institutionId, name: 'Tuition', amount: 1000, frequency: 'MONTHLY' } })).id;

    // Family 1: two siblings, one guardian phone.
    await mkStudent('rahim', 'Rahim', '01711000011', 'f1');
    await mkStudent('karima', 'Karima', '01711000011', 'f1');
    await mkInvoice(s.rahim, 1000, 40);
    await mkInvoice(s.karima, 500, 10);
    // Family 2.
    await mkStudent('sumon', 'Sumon', '01711000022');
    await mkInvoice(s.sumon, 800, 20);
    // No phone.
    await mkStudent('nophone', 'Nophone', null);
    await mkInvoice(s.nophone, 700, 20);
    // Below the ৳1 minimum.
    await mkStudent('tiny', 'Tiny', '01711000055');
    await mkInvoice(s.tiny, 0.5, 20);
    // Reminded from the dues page yesterday.
    await mkStudent('dues', 'Duepage', '01711000066');
    await mkInvoice(s.dues, 900, 20);
    smsStatus.value = 'SENT';
    await sendReminders(a.institutionId, a.usersByRole.ADMIN.userId, { studentIds: [s.dues], channels: ['SMS'] });
    await prisma.feeDuesReminderLog.updateMany({ where: { institutionId: a.institutionId, studentId: s.dues }, data: { createdAt: new Date(Date.now() - DAY) } });
    smsCalls.length = 0;
  }, 120_000);

  afterAll(async () => {
    for (const f of [a, b]) {
      const where = { institutionId: f.institutionId };
      await prisma.aiDraft.deleteMany({ where }).catch(() => undefined);
      await prisma.aiSettings.deleteMany({ where }).catch(() => undefined);
      await prisma.aiInteraction.deleteMany({ where }).catch(() => undefined);
      await prisma.aiUsageLog.deleteMany({ where }).catch(() => undefined);
      await prisma.usageRecord.deleteMany({ where }).catch(() => undefined);
      await prisma.studentFeeStatus.deleteMany({ where }).catch(() => undefined);
      await prisma.feeDuesReminderLog.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingEnrolmentInvoice.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingEnrolment.deleteMany({ where }).catch(() => undefined);
      await prisma.coachingBatch.deleteMany({ where }).catch(() => undefined);
      await prisma.guardianStudent.deleteMany({ where: { student: where } }).catch(() => undefined);
    }
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  });

  it('prepare drafts one SMS per eligible family and none for skipped ones', async () => {
    const res = await post(a, '/ai/fee-recovery/prepare', {}, 'ACCOUNTANT');
    expect(res.status).toBe(200);
    expect(res.body.data.created).toBe(2);
    expect(res.body.data.skipped).toEqual({ NO_PHONE: 1, BELOW_MIN: 1, RECENTLY_REMINDED: 1 });
    const list = await drafts();
    expect(list).toHaveLength(2);
    expect(list.every((d) => d.feature === 'fee_recovery' && d.entityType === 'Family' && d.status === 'DRAFT')).toBe(true);
    const f1 = await draftFor('rahim');
    expect(f1).toBeDefined(); // primary = the child owing most
    expect(f1.content).toContain('1,500');
    expect(f1.content).toMatch(/Rahim/);
    expect(f1.content).toMatch(/Karima/);
    expect(smsCalls).toHaveLength(0); // prepare never sends
  });

  it('a second prepare the same day reuses the open drafts (no duplicates)', async () => {
    const r = await prepareRecovery({ institutionId: a.institutionId, userId: a.usersByRole.ADMIN.userId }, {});
    expect(r.created).toBe(0);
    expect(r.existing).toBe(2);
    expect(await drafts()).toHaveLength(2);
  });

  it('lists the summary and drafts with amount, days overdue and phone (masked)', async () => {
    const res = await get(a, '/ai/fee-recovery', 'ACCOUNTANT');
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.summary).toMatchObject({ families: 5, amount: 1500 + 800 + 700 + 0.5 + 900 });
    expect(d.drafts).toHaveLength(2);
    const f1 = d.drafts.find((x: { entityId: string }) => x.entityId === s.rahim);
    expect(f1.family).toMatchObject({ amount: 1500, oldestOverdueDays: 40 });
    expect(f1.family.students).toHaveLength(2);
    expect(f1.family.phone).not.toContain('01711000011');
    expect(d.settings).toMatchObject({ minDaysBetween: 7, minAmount: 1, autoPrepare: false });
  });

  it('teachers and other schools are kept out', async () => {
    expect((await get(a, '/ai/fee-recovery', 'TEACHER')).status).toBe(403);
    const f1 = await draftFor('rahim');
    expect((await post(b, '/ai/fee-recovery/approve', { draftIds: [f1.id] })).status).toBe(404);
    expect((await post(b, `/ai/fee-recovery/${f1.id}/reject`, {})).status).toBe(404);
    await expect(approveRecovery(b.institutionId, requester(b), [f1.id])).rejects.toMatchObject({ statusCode: 404 });
    expect(smsCalls).toHaveLength(0);
    expect((await draftFor('rahim')).status).toBe('DRAFT');
  });

  it('SMS credit shortage keeps the draft APPROVED with the error; a retry sends it', async () => {
    const f2 = await draftFor('sumon');
    smsStatus.value = 'SKIPPED';
    const r1 = await approveRecovery(a.institutionId, requester(a), [f2.id]);
    expect(r1.sent).toBe(0);
    expect(r1.failed).toEqual([{ id: f2.id, error: expect.stringContaining('INSUFFICIENT_CREDITS') }]);
    let d = await prisma.aiDraft.findUniqueOrThrow({ where: { id: f2.id } });
    expect(d.status).toBe('APPROVED');
    expect(d.sendError).toContain('INSUFFICIENT_CREDITS');
    expect((await prisma.studentFeeStatus.findUnique({ where: { studentId: s.sumon } }))?.lastRemindedAt ?? null).toBeNull();

    smsStatus.value = 'SENT';
    smsCalls.length = 0;
    const r2 = await post(a, '/ai/fee-recovery/approve', { draftIds: [f2.id], edits: { [f2.id]: 'Edited reminder text for Sumon' } }, 'ACCOUNTANT');
    expect(r2.status).toBe(200);
    expect(r2.body.data.sent).toBe(1);
    expect(smsCalls).toHaveLength(1);
    expect(smsCalls[0]).toMatchObject({ text: 'Edited reminder text for Sumon' });
    expect(smsCalls[0].opts.institutionId).toBe(a.institutionId);
    d = await prisma.aiDraft.findUniqueOrThrow({ where: { id: f2.id } });
    expect(d.status).toBe('PUBLISHED');
    expect(d.sendError).toBeNull();
    expect(d.content).toBe('Edited reminder text for Sumon');
    expect((await prisma.studentFeeStatus.findUnique({ where: { studentId: s.sumon } }))?.lastRemindedAt).toBeTruthy();
  });

  it('two staff approving the same draft at once → exactly one SMS; every child gets lastRemindedAt', async () => {
    const f1 = await draftFor('rahim');
    smsCalls.length = 0;
    const [x, y] = await Promise.all([
      approveRecovery(a.institutionId, requester(a, 'ADMIN'), [f1.id]),
      approveRecovery(a.institutionId, requester(a, 'ACCOUNTANT'), [f1.id]),
    ]);
    expect(x.sent + y.sent).toBe(1);
    expect(smsCalls).toHaveLength(1);
    expect(smsCalls[0].to).toBe('8801711000011');
    expect((await prisma.aiDraft.findUniqueOrThrow({ where: { id: f1.id } })).status).toBe('PUBLISHED');
    for (const k of ['rahim', 'karima']) {
      expect((await prisma.studentFeeStatus.findUnique({ where: { studentId: s[k] } }))?.lastRemindedAt).toBeTruthy();
    }
    // A reminder log row per child, so the dues page shows "last reminded" for both.
    expect(await prisma.feeDuesReminderLog.count({ where: { institutionId: a.institutionId, studentId: { in: [s.rahim, s.karima] }, status: 'SENT' } })).toBe(2);

    // Approving again later never resends.
    const again = await approveRecovery(a.institutionId, requester(a), [f1.id]);
    expect(again.sent).toBe(0);
    expect(smsCalls).toHaveLength(1);
  });

  it('families just reminded by AI are skipped by the next prepare', async () => {
    const r = await prepareRecovery({ institutionId: a.institutionId, userId: a.usersByRole.ADMIN.userId }, {});
    expect(r.created).toBe(0);
    expect(r.skipped.RECENTLY_REMINDED).toBe(3);
  });

  it('coaching instalment reminders respect the same gap and set it', async () => {
    expect((await put(a, '/institution/modules', { modules: { coaching: true } })).status).toBe(200);
    const today = dhakaDateKey(new Date());
    const batch = await post(a, '/coaching/batches', {
      name: 'Gap batch', course: 'Physics', feeAmount: 2000, feeType: 'INSTALMENTS',
      instalments: [{ label: '1st', amount: 1000, dueDate: addDays(today, 30) }, { label: '2nd', amount: 1000, dueDate: addDays(today, 60) }],
      smsReminders: true,
    });
    expect(batch.status).toBe(201);
    await mkStudent('coach', 'Coachkid', '01711000077');
    for (const k of ['sumon', 'coach']) {
      const e = await post(a, `/coaching/batches/${batch.body.data.id}/enrol`, { studentId: s[k] });
      expect(e.status).toBe(201);
      const links = await prisma.coachingEnrolmentInvoice.findMany({ where: { enrolmentId: e.body.data.enrolment.id }, orderBy: { seq: 'asc' } });
      await prisma.coachingEnrolmentInvoice.update({ where: { id: links[0].id }, data: { dueDate: new Date(`${addDays(today, -3)}T00:00:00Z`) } });
      await prisma.invoice.update({ where: { id: links[0].invoiceId }, data: { dueDate: new Date(Date.now() - 3 * DAY) } });
    }
    smsCalls.length = 0;
    const r = await runCoachingReminders(a.institutionId);
    // Sumon was reminded by AI today → skipped; the new student is texted.
    expect(r).toMatchObject({ sent: 1, recentlyReminded: 1 });
    expect(smsCalls.map((c) => c.to)).toEqual(['01711000077']);
    expect((await prisma.studentFeeStatus.findUnique({ where: { studentId: s.coach } }))?.lastRemindedAt).toBeTruthy();
    // The stamp of the skipped instalment is left open for a later run.
    expect(await prisma.coachingEnrolmentInvoice.count({ where: { institutionId: a.institutionId, enrolment: { studentId: s.sumon }, NOT: { overdueReminderAt: null } } })).toBe(0);

    // …and AI prepare now skips the coaching family too.
    const p = await prepareRecovery({ institutionId: a.institutionId, userId: a.usersByRole.ADMIN.userId }, {});
    expect(p.created).toBe(0);
    expect(p.skipped.RECENTLY_REMINDED).toBe(4);
  });

  it('settings: saved per school, validated (422), and a shorter gap re-opens families', async () => {
    expect((await put(a, '/ai/fee-recovery/settings', { minDaysBetween: -1 })).status).toBe(422);
    expect((await put(a, '/ai/fee-recovery/settings', { minDaysBetween: 7 }, 'TEACHER')).status).toBe(403);
    const ok = await put(a, '/ai/fee-recovery/settings', { minDaysBetween: 0, minAmount: 1, language: 'en', tone: 'friendly', autoPrepare: true });
    expect(ok.status).toBe(200);
    expect(ok.body.data).toMatchObject({ minDaysBetween: 0, language: 'en', tone: 'friendly', autoPrepare: true });
    expect((await get(b, '/ai/fee-recovery')).body.data.settings.autoPrepare).toBe(false);
    const p = await prepareRecovery({ institutionId: a.institutionId, userId: a.usersByRole.ADMIN.userId }, {});
    expect(p.created).toBe(4);
  });

  it('reject closes a draft without sending', async () => {
    const open = (await drafts()).filter((d) => d.status === 'DRAFT');
    smsCalls.length = 0;
    const res = await post(a, `/ai/fee-recovery/${open[0].id}/reject`, {}, 'ACCOUNTANT');
    expect(res.status).toBe(200);
    expect((await prisma.aiDraft.findUniqueOrThrow({ where: { id: open[0].id } })).status).toBe('REJECTED');
    const r = await approveRecovery(a.institutionId, requester(a), [open[0].id]);
    expect(r.sent).toBe(0);
    expect(smsCalls).toHaveLength(0);
  });

  it('the review queue approve route sends fee recovery drafts too (once)', async () => {
    const open = (await drafts()).filter((d) => d.status === 'DRAFT');
    smsCalls.length = 0;
    const res = await post(a, `/ai/drafts/${open[0].id}/approve`, {});
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PUBLISHED');
    expect(smsCalls).toHaveLength(1);
    expect((await post(a, `/ai/drafts/${open[0].id}/approve`, {})).status).toBe(422);
    expect(smsCalls).toHaveLength(1);
  });

  // money-fixes 16: the SMS left (and was charged) but a later step threw.
  it('a send that went out but failed afterwards is never sent (or charged) again', async () => {
    const open = (await drafts()).filter((d) => d.status === 'DRAFT');
    expect(open.length).toBeGreaterThan(0);
    smsCalls.length = 0;
    smsStatus.value = 'THROW_AFTER_SEND';
    const r1 = await approveRecovery(a.institutionId, requester(a), [open[0].id]);
    expect(r1.sent).toBe(0);
    expect(smsCalls).toHaveLength(1);
    smsStatus.value = 'SENT';
    const r2 = await approveRecovery(a.institutionId, requester(a), [open[0].id]);
    expect(r2.sent).toBe(0);
    expect(r2.alreadyDone).toBe(1);
    expect(smsCalls).toHaveLength(1); // no second SMS, no second charge
    const d = await prisma.aiDraft.findUniqueOrThrow({ where: { id: open[0].id } });
    expect(d.status).toBe('APPROVED');
    expect(d.sendError).toBeNull();
  });
});
