import request from 'supertest';
import app from '../src/app';
import { clearModuleCache } from '../src/modules/institution/modules.service';
import { MODULE_KEYS } from '../src/modules/institution/modules.registry';
import { createTestInstitution, cleanupInstitution, disconnectFixtures, prisma, type InstitutionFixture } from './helpers/fixtures';

// =============================================================================
// Web push subscriptions: one row per device endpoint, owned by one user.
// Hits a real Postgres (DATABASE_URL must point at a disposable test DB).
// =============================================================================

const ep = (n: string) => `https://fcm.googleapis.com/fcm/send/test-${n}-${Date.now()}`;
const keys = { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' };

describe('/api/v1/push', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;

  beforeAll(async () => {
    a = await createTestInstitution('push-a');
    b = await createTestInstitution('push-b');
  });

  afterAll(async () => {
    await prisma.pushSubscription.deleteMany({ where: { institutionId: { in: [a.institutionId, b.institutionId] } } });
    await cleanupInstitution(a);
    await cleanupInstitution(b);
    await disconnectFixtures();
  });

  const subscribe = (f: InstitutionFixture, role: keyof InstitutionFixture['usersByRole'], endpoint: string) =>
    request(app)
      .post('/api/v1/push/subscribe')
      .set('Authorization', `Bearer ${f.usersByRole[role].token}`)
      .set('User-Agent', 'jest-phone')
      .send({ endpoint, keys });

  const unsubscribe = (f: InstitutionFixture, role: keyof InstitutionFixture['usersByRole'], endpoint: string) =>
    request(app).delete('/api/v1/push/subscribe').set('Authorization', `Bearer ${f.usersByRole[role].token}`).send({ endpoint });

  it('registers push_notifications as an optional module, on by default', () => {
    expect(MODULE_KEYS).toContain('push_notifications');
  });

  it('subscribe stores one row per endpoint (repeat posts do not duplicate)', async () => {
    const endpoint = ep('dup');
    expect((await subscribe(a, 'GUARDIAN', endpoint)).status).toBe(204);
    expect((await subscribe(a, 'GUARDIAN', endpoint)).status).toBe(204);
    const rows = await prisma.pushSubscription.findMany({ where: { endpoint } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ institutionId: a.institutionId, userId: a.usersByRole.GUARDIAN.userId, p256dh: keys.p256dh, auth: keys.auth, userAgent: 'jest-phone' });
  });

  it('same user on two devices gets two rows', async () => {
    await subscribe(a, 'TEACHER', ep('t1'));
    await subscribe(a, 'TEACHER', ep('t2'));
    const n = await prisma.pushSubscription.count({ where: { userId: a.usersByRole.TEACHER.userId } });
    expect(n).toBe(2);
  });

  it("an endpoint reused by another school's user moves to the new owner", async () => {
    const endpoint = ep('shared');
    await subscribe(b, 'GUARDIAN', endpoint);
    await subscribe(a, 'STUDENT', endpoint);
    const rows = await prisma.pushSubscription.findMany({ where: { endpoint } });
    expect(rows).toHaveLength(1);
    expect(rows[0].institutionId).toBe(a.institutionId);
    expect(rows[0].userId).toBe(a.usersByRole.STUDENT.userId);
  });

  it("DELETE removes only the caller's own row", async () => {
    const endpoint = ep('own');
    await subscribe(a, 'ADMIN', endpoint);
    expect((await unsubscribe(a, 'TEACHER', endpoint)).status).toBe(204);
    expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(1);
    expect((await unsubscribe(a, 'ADMIN', endpoint)).status).toBe(204);
    expect(await prisma.pushSubscription.count({ where: { endpoint } })).toBe(0);
  });

  it('rejects a non-https endpoint and missing keys with 422 (validation convention)', async () => {
    const tok = `Bearer ${a.usersByRole.ADMIN.token}`;
    expect((await request(app).post('/api/v1/push/subscribe').set('Authorization', tok).send({ endpoint: 'http://evil.test/x', keys })).status).toBe(422);
    expect((await request(app).post('/api/v1/push/subscribe').set('Authorization', tok).send({ endpoint: ep('nokeys') })).status).toBe(422);
  });

  it('accepts only real push services (FCM, Mozilla, Windows, Apple)', async () => {
    const tok = `Bearer ${a.usersByRole.ADMIN.token}`;
    const post = (endpoint: string) => request(app).post('/api/v1/push/subscribe').set('Authorization', tok).send({ endpoint, keys });
    for (const bad of ['https://evil.test/x', 'https://fcm.googleapis.com.evil.test/x', 'https://169.254.169.254/latest', 'https://localhost/x']) {
      expect((await post(bad)).status).toBe(422);
    }
    for (const ok of [
      `https://updates.push.services.mozilla.com/wpush/v2/${Date.now()}`,
      `https://wns2-par02p.notify.windows.com/w/?token=${Date.now()}`,
      `https://web.push.apple.com/${Date.now()}`,
    ]) {
      expect((await post(ok)).status).toBe(204);
    }
  });

  it('keeps at most 10 devices per user, dropping the least recently used', async () => {
    const uid = a.usersByRole.ACCOUNTANT.userId;
    const first = ep('cap-first');
    await subscribe(a, 'ACCOUNTANT', first);
    for (let i = 0; i < 11; i++) await subscribe(a, 'ACCOUNTANT', ep(`cap-${i}`));
    const rows = await prisma.pushSubscription.findMany({ where: { userId: uid } });
    expect(rows).toHaveLength(10);
    expect(rows.find((r) => r.endpoint === first)).toBeUndefined();
  });

  it('requires sign-in', async () => {
    expect((await request(app).post('/api/v1/push/subscribe').send({ endpoint: ep('anon'), keys })).status).toBe(401);
  });

  it('returns 403 when the school switched push off', async () => {
    await prisma.institution.update({ where: { id: b.institutionId }, data: { modules: { push_notifications: false } } });
    clearModuleCache(b.institutionId);
    const res = await subscribe(b, 'GUARDIAN', ep('off'));
    expect(res.status).toBe(403);
    await prisma.institution.update({ where: { id: b.institutionId }, data: { modules: {} } });
    clearModuleCache(b.institutionId);
  });

  it('public-key reports enabled:false while VAPID keys are unset', async () => {
    const res = await request(app).get('/api/v1/push/public-key').set('Authorization', `Bearer ${a.usersByRole.GUARDIAN.token}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual({ enabled: false, publicKey: null });
  });
});
