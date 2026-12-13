import request from 'supertest';
import app from '../src/app';
import { clearAccessCache } from '../src/modules/permissions/permissions.access';
import { addressRecipients, type CampaignRecipient } from '../src/modules/campaigns/campaigns.audience';
import { inAppTitle, runCampaign } from '../src/modules/campaigns/campaigns.runner';
import { splitName } from '../src/modules/enquiries/enquiries.logic';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// fix/uat-minor — minor/cosmetic UAT bugs with a server-side part, proven
// through the API (or the pure function the API uses). Bug IDs refer to
// docs/qa/BUG_TRACKER.csv.
// =============================================================================

type Role = keyof InstitutionFixture['usersByRole'];

async function waitFor<T>(fn: () => Promise<T | null | undefined>, ms = 3000): Promise<T | null> {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const v = await fn();
    if (v) return v;
    await new Promise((r) => setTimeout(r, 50));
  }
  return null;
}

describe('fix/uat-minor UAT bug fixes', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const auth = (f: InstitutionFixture, role: Role) => ({ Authorization: `Bearer ${f.usersByRole[role].token}` });

  beforeAll(async () => {
    a = await createTestInstitution('umfa');
    b = await createTestInstitution('umfb');
    clearAccessCache();
  }, 60_000);

  afterAll(async () => {
    for (const f of [a, b].filter(Boolean)) {
      const where = { institutionId: f.institutionId };
      await prisma.notification.deleteMany({ where }).catch(() => {});
      await prisma.notificationDelivery.deleteMany({ where }).catch(() => {});
      await prisma.message.deleteMany({ where }).catch(() => {});
      await prisma.libraryIssue.deleteMany({ where }).catch(() => {});
      await prisma.libraryBook.deleteMany({ where }).catch(() => {});
      await prisma.leaveType.deleteMany({ where }).catch(() => {});
      await prisma.messageCampaign.deleteMany({ where }).catch(() => {});
      await cleanupInstitution(f);
    }
    await disconnectFixtures();
  }, 60_000);

  // ── B014 / B107 ─────────────────────────────────────────────────────────
  it('B014/B107: a direct message rings the receiver’s bell (and only theirs)', async () => {
    const res = await request(app)
      .post('/api/v1/messages')
      .set(auth(a, 'GUARDIAN'))
      .send({ receiverId: a.usersByRole.ADMIN.userId, content: 'Assalamu alaikum, a question about fees.' });
    expect({ status: res.status, msg: res.body?.message }).toMatchObject({ status: 201 });

    const bell = await waitFor(() =>
      prisma.notification.findFirst({
        where: { institutionId: a.institutionId, recipientUserId: a.usersByRole.ADMIN.userId, type: 'MESSAGE_RECEIVED' },
      }),
    );
    expect(bell).not.toBeNull();
    expect(bell!.title).toContain('New message from');
    expect(bell!.body).toContain('question about fees');
    expect(bell!.data).toMatchObject({ link: '/messages' });

    // The sender gets nothing, and nothing lands in another school.
    expect(
      await prisma.notification.count({ where: { recipientUserId: a.usersByRole.GUARDIAN.userId, type: 'MESSAGE_RECEIVED' } }),
    ).toBe(0);
    expect(await prisma.notification.count({ where: { institutionId: b.institutionId, type: 'MESSAGE_RECEIVED' } })).toBe(0);
  });

  // ── B013 ────────────────────────────────────────────────────────────────
  it('B013: on a shared phone the guardian, not the student, is the SMS recipient', () => {
    const people: CampaignRecipient[] = [
      { userId: 's1', studentId: 'st1', name: 'Child One', role: 'STUDENT', phone: '01711000001', email: null },
      { userId: 's2', studentId: 'st2', name: 'Own Phone', role: 'STUDENT', phone: '01711000002', email: null },
      { userId: 'g1', guardianId: 'gd1', name: 'Parent One', role: 'GUARDIAN', phone: '+8801711000001', email: null },
    ];
    const { addressed } = addressRecipients('SMS', people);
    expect(addressed).toHaveLength(2);
    const shared = addressed.find((r) => r.address.endsWith('1711000001'))!;
    expect(shared.role).toBe('GUARDIAN');
    expect(shared.name).toBe('Parent One');
    // Order is kept and a student with their own number still gets it.
    expect(addressed.map((r) => r.name)).toEqual(['Parent One', 'Own Phone']);
  });

  // ── B033 ────────────────────────────────────────────────────────────────
  it('B033: the last word is the last name when converting an enquiry', () => {
    expect(splitName('UAT Rafi Hasan')).toEqual({ firstName: 'UAT Rafi', lastName: 'Hasan' });
    expect(splitName('Md. Abdur Rahim')).toEqual({ firstName: 'Md. Abdur', lastName: 'Rahim' });
    expect(splitName('Rahim')).toEqual({ firstName: 'Rahim', lastName: '' });
  });

  // ── B074 ────────────────────────────────────────────────────────────────
  it('B074: a school with no subscription gets 200 null, not a 404 on every page', async () => {
    const res = await request(app).get('/api/v1/billing/subscription').set(auth(a, 'ADMIN'));
    expect(res.status).toBe(200);
    expect(res.body.data).toBeNull();
  });

  // ── B068 ────────────────────────────────────────────────────────────────
  it('B068: a leave type can be saved as unpaid', async () => {
    const res = await request(app)
      .post('/api/v1/leave/types')
      .set(auth(a, 'ADMIN'))
      .send({ name: 'Hajj Leave', description: 'unpaid', isPaid: false });
    expect({ status: res.status, msg: res.body?.message }).toMatchObject({ status: 201 });
    const saved = await prisma.leaveType.findFirst({ where: { institutionId: a.institutionId, name: 'Hajj Leave' } });
    expect(saved?.isPaid).toBe(false);
  });

  // ── B089 ────────────────────────────────────────────────────────────────
  it('B089: the same title cannot be issued twice to the same student', async () => {
    const book = await prisma.libraryBook.create({
      data: { institutionId: a.institutionId, title: 'Calculus I', author: 'Stewart', totalCopies: 3, availableCopies: 3 },
    });
    const body = { bookId: book.id, studentId: a.studentId, dueDate: new Date(Date.now() + 7 * 864e5).toISOString() };
    const first = await request(app).post('/api/v1/library/issues').set(auth(a, 'ADMIN')).send(body);
    expect({ status: first.status, msg: first.body?.message }).toMatchObject({ status: 201 });

    const second = await request(app).post('/api/v1/library/issues').set(auth(a, 'ADMIN')).send(body);
    expect(second.status).toBe(409);
    expect(await prisma.libraryIssue.count({ where: { institutionId: a.institutionId, bookId: book.id } })).toBe(1);
    // The refused issue did not take a copy.
    expect((await prisma.libraryBook.findUniqueOrThrow({ where: { id: book.id } })).availableCopies).toBe(2);
  });

  // ── B090 ────────────────────────────────────────────────────────────────
  it('B090: system health lists off/demo services and is not "Operational" when any are off', async () => {
    const res = await request(app).get('/api/v1/institution/super-admin/system-health').set(auth(a, 'SUPER_ADMIN'));
    expect(res.status).toBe(200);
    const h = res.body.data;
    expect(h.services).toEqual(
      expect.objectContaining({ backgroundJobs: expect.any(String), sms: expect.any(String), email: expect.any(String) }),
    );
    expect(Array.isArray(h.warnings)).toBe(true);
    expect(h.status).toBe(h.warnings.length ? 'DEGRADED' : 'OPERATIONAL');
    // The test environment has no SMS provider and no email transport.
    expect(h.services.sms).toBe('OFF');
    expect(h.warnings.some((w: string) => w.startsWith('SMS is off'))).toBe(true);
  });

  // ── B108 ────────────────────────────────────────────────────────────────
  it('B108: an in-app campaign without a subject is titled from its first line or the school', () => {
    expect(inAppTitle(null, '\n  Exam starts Sunday at 9 AM\nBring your admit card.', 'Dhaka City School')).toBe('Exam starts Sunday at 9 AM');
    expect(inAppTitle('  ', '', 'Dhaka City School')).toBe('Dhaka City School');
    expect(inAppTitle('Holiday notice', 'Body', 'X')).toBe('Holiday notice');
    expect(inAppTitle(null, 'x'.repeat(100), 'X')).toHaveLength(80);
  });

  // ── B109 ────────────────────────────────────────────────────────────────
  it('B109: an SMS campaign with SMS switched off finishes (demo), it does not stay Sending', async () => {
    const campaign = await prisma.messageCampaign.create({
      data: {
        institutionId: a.institutionId,
        channel: 'SMS',
        body: 'Dear guardian, {{name}}',
        status: 'SENDING',
        audience: { roles: ['GUARDIAN'], classIds: [], sectionIds: [], userIds: [], groupIds: [] },
        createdByUserId: a.usersByRole.ADMIN.userId,
      } as never,
    });
    await runCampaign(campaign.id);
    const done = await prisma.messageCampaign.findUniqueOrThrow({ where: { id: campaign.id } });
    expect(done.status).not.toBe('SENDING');
    expect(done.isDemo).toBe(true);
  });
});
