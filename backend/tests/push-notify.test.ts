// =============================================================================
// notify() only queues PUSH for people who registered a device, so a school-wide
// event never fills the queue with pushes for parents who never turned push on.
// Real Postgres; the queue is mocked.
// =============================================================================

jest.mock('../src/queues/notificationQueue', () => ({
  enqueueNotification: jest.fn(async () => undefined),
}));

import { enqueueNotification } from '../src/queues/notificationQueue';
import { env } from '../src/config/env';
import { notify } from '../src/modules/notifications/notifications.service';
import { usersWithPush, upsertSubscription, listForUser } from '../src/modules/push/push.service';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

const enqueue = enqueueNotification as jest.Mock;

describe('notify() + push', () => {
  let a: InstitutionFixture;
  let other: InstitutionFixture;
  const original = { pub: env.VAPID_PUBLIC_KEY, priv: env.VAPID_PRIVATE_KEY };

  beforeAll(async () => {
    a = await createTestInstitution('push-notify');
    other = await createTestInstitution('push-notify-b');
    await prisma.pushSubscription.create({
      data: { institutionId: a.institutionId, userId: a.usersByRole.GUARDIAN.userId, endpoint: `https://push.test/notify-${Date.now()}`, p256dh: 'p', auth: 'a' },
    });
  });

  afterAll(async () => {
    env.VAPID_PUBLIC_KEY = original.pub;
    env.VAPID_PRIVATE_KEY = original.priv;
    await prisma.pushSubscription.deleteMany({ where: { institutionId: { in: [a.institutionId, other.institutionId] } } });
    await prisma.notificationDelivery.deleteMany({ where: { institutionId: { in: [a.institutionId, other.institutionId] } } });
    await prisma.notification.deleteMany({ where: { institutionId: { in: [a.institutionId, other.institutionId] } } });
    await cleanupInstitution(a);
    await cleanupInstitution(other);
    await disconnectFixtures();
  });

  beforeEach(() => enqueue.mockClear());

  const pushJobs = () => enqueue.mock.calls.map((c) => c[0]).filter((j) => j.channel === 'PUSH');

  it('usersWithPush returns only users of this school that have a device', async () => {
    const set = await usersWithPush(a.institutionId, [a.usersByRole.GUARDIAN.userId, a.usersByRole.TEACHER.userId]);
    expect([...set]).toEqual([a.usersByRole.GUARDIAN.userId]);
    expect((await usersWithPush(other.institutionId, [a.usersByRole.GUARDIAN.userId])).size).toBe(0);
  });

  it('a deactivated, suspended or trashed user gets no push', async () => {
    const uid = a.usersByRole.GUARDIAN.userId;
    for (const data of [{ isActive: false }, { status: 'SUSPENDED' as never }, { deletedAt: new Date() }]) {
      await prisma.user.update({ where: { id: uid }, data });
      expect((await usersWithPush(a.institutionId, [uid])).size).toBe(0);
      await prisma.user.update({ where: { id: uid }, data: { isActive: true, status: 'ACTIVE', deletedAt: null } });
    }
    expect((await usersWithPush(a.institutionId, [uid])).size).toBe(1);
  });

  it('a device whose sign-in was revoked or expired gets no push (lost phone, sign out everywhere)', async () => {
    const uid = a.usersByRole.TEACHER.userId;
    const fam = `fam-${Date.now()}`;
    const rotated = `rot-${Date.now()}`;
    await prisma.refreshToken.create({ data: { id: fam, familyId: fam, userId: uid, token: `t1-${fam}`, expiresAt: new Date(Date.now() + 86400000), isRevoked: true, rotatedAt: new Date() } });
    await prisma.refreshToken.create({ data: { id: rotated, familyId: fam, userId: uid, token: `t2-${fam}`, expiresAt: new Date(Date.now() + 86400000) } });
    const endpoint = `https://fcm.googleapis.com/fcm/send/session-${Date.now()}`;
    // Subscribed with the rotated (current) session id; stored against the sign-in family.
    await upsertSubscription(a.institutionId, uid, { endpoint, keys: { p256dh: 'p', auth: 'a' } }, 'jest', rotated);
    expect((await prisma.pushSubscription.findUnique({ where: { endpoint } }))?.sessionFamilyId).toBe(fam);
    expect((await usersWithPush(a.institutionId, [uid])).has(uid)).toBe(true);
    expect(await listForUser(a.institutionId, uid)).toHaveLength(1);

    await prisma.refreshToken.update({ where: { id: rotated }, data: { isRevoked: true } });
    expect((await usersWithPush(a.institutionId, [uid])).has(uid)).toBe(false);
    expect(await listForUser(a.institutionId, uid)).toHaveLength(0);

    await prisma.refreshToken.update({ where: { id: rotated }, data: { isRevoked: false, expiresAt: new Date(Date.now() - 1000) } });
    expect(await listForUser(a.institutionId, uid)).toHaveLength(0);

    await prisma.pushSubscription.delete({ where: { endpoint } });
    await prisma.refreshToken.deleteMany({ where: { familyId: fam } });
  });

  it('with push configured, queues PUSH only for the subscribed recipient', async () => {
    env.VAPID_PUBLIC_KEY = 'pub';
    env.VAPID_PRIVATE_KEY = 'priv';
    await notify({
      institutionId: a.institutionId,
      type: 'EVENT_PUBLISHED',
      recipientUserIds: [a.usersByRole.GUARDIAN.userId, a.usersByRole.TEACHER.userId, a.usersByRole.STUDENT.userId],
      vars: { eventTitle: 'Sports day', eventWhen: '25 Dec', venue: 'Field' },
      contextId: `evt-${Date.now()}`,
    });
    const jobs = pushJobs();
    expect(jobs).toHaveLength(1);
    expect(jobs[0].recipientUserId).toBe(a.usersByRole.GUARDIAN.userId);
    const pushRows = await prisma.notificationDelivery.count({ where: { institutionId: a.institutionId, channel: 'PUSH' } });
    expect(pushRows).toBe(0); // only the worker writes the PUSH delivery row
  });

  it('with push not configured, queues no PUSH at all', async () => {
    env.VAPID_PUBLIC_KEY = undefined;
    env.VAPID_PRIVATE_KEY = undefined;
    await notify({
      institutionId: a.institutionId,
      type: 'EVENT_PUBLISHED',
      recipientUserIds: [a.usersByRole.GUARDIAN.userId],
      vars: { eventTitle: 'Prize giving', eventWhen: '26 Dec', venue: 'Hall' },
      contextId: `evt2-${Date.now()}`,
    });
    expect(pushJobs()).toHaveLength(0);
  });
});
