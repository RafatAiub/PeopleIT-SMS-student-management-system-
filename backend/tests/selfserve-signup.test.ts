// Self-serve sign-up: form → emailed 6-digit code → school created (2026-12-20).
import request from 'supertest';
import app from '../src/app';
import * as authMail from '../src/modules/auth/auth.mail';
import { prisma, disconnectFixtures } from './helpers/fixtures';

jest.setTimeout(180000);
const stamp = Date.now();
const tail = String(stamp).slice(-6);
const created: string[] = [];
const BASE = '/api/v1/institution-applications/signup';

// Every code we "email" lands here, keyed by lower-case address.
const sent = new Map<string, string>();
const mailSpy = jest.spyOn(authMail, 'sendSignupCodeEmail').mockImplementation(async (opts) => {
  sent.set(opts.to.toLowerCase(), opts.code);
});

let n = 0;
const email = (tag: string) => `su.${tag}.${stamp}@test.local`;
const body = (tag: string, extra: Record<string, unknown> = {}) => ({
  institutionName: `Self Serve School ${tag}`,
  slug: `7${tail}${String(++n).padStart(2, '0')}`,
  firstName: 'Rahim',
  lastName: 'Uddin',
  email: email(tag),
  phone: '01812345678',
  password: 'Secret123!',
  ...extra,
});

// The browser that sent the form gets a token; verify/resend need it (review I1).
const tokens = new Map<string, string>();
const start = async (b: Record<string, unknown>) => {
  const r = await request(app).post(BASE).send(b);
  if (r.status === 200) tokens.set(String(b.email).toLowerCase(), r.body.data.signupToken);
  return r;
};
const tok = (em: string) => tokens.get(em.toLowerCase()) ?? 'none';
const verify = (em: string, code: string, signupToken = tok(em)) =>
  request(app).post(`${BASE}/verify`).send({ email: em, code, signupToken });
const resend = (em: string, signupToken = tok(em)) => request(app).post(`${BASE}/resend`).send({ email: em, signupToken });
const wrong = (code: string) => (code === '000000' ? '111111' : '000000');

async function track(slug: string) {
  const inst = await prisma.institution.findUniqueOrThrow({ where: { slug }, include: { subscription: { include: { plan: true } } } });
  created.push(inst.id);
  return inst.subscription?.plan.slug ?? null;
}

afterAll(async () => {
  mailSpy.mockRestore();
  await prisma.pendingSignup.deleteMany({ where: { email: { contains: `.${stamp}@test.local` } } }).catch(() => undefined);
  const ids = [...new Set(created)];
  await prisma.auditLog.deleteMany({ where: { institutionId: { in: ids } } }).catch(() => undefined);
  for (const id of ids) {
    await prisma.refreshToken.deleteMany({ where: { user: { institutionId: id } } }).catch(() => undefined);
    await prisma.institutionBillingProfile.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.subscription.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.user.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.branch.deleteMany({ where: { institutionId: id } }).catch(() => undefined);
    await prisma.institution.delete({ where: { id } }).catch(() => undefined);
  }
  await disconnectFixtures();
}, 120000);

describe('self-serve sign-up with email code', () => {
  it('step 1 sends a code and creates nothing; step 2 creates a free school and the admin can sign in', async () => {
    const b = body('ok');
    const before = await prisma.institution.count();
    const r = await start(b);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ email: b.email, expiresInMinutes: 10 });
    expect(sent.get(b.email)).toMatch(/^\d{6}$/);
    expect(await prisma.institution.count()).toBe(before);

    const v = await verify(b.email, sent.get(b.email)!);
    expect(v.status).toBe(201);
    expect(v.body.data).toMatchObject({ slug: b.slug, email: b.email, trialEndsAt: null, generatedCode: false });
    expect(await track(b.slug)).toBe('free');
    expect(await prisma.pendingSignup.findUnique({ where: { email: b.email } })).toBeNull();

    const login = await request(app).post('/api/v1/auth/login').send({ identifier: b.email, password: 'Secret123!' });
    expect(login.status).toBe(200);
    expect(login.body.data.user.role).toBe('ADMIN');
  });

  it('stores neither the code nor the password in plain text', async () => {
    const b = body('hash');
    await start(b);
    const row = await prisma.pendingSignup.findUniqueOrThrow({ where: { email: b.email } });
    expect(row.codeHash).not.toBe(sent.get(b.email));
    expect(row.passwordHash).not.toContain('Secret123!');
  });

  it('wrong code says how many tries are left; after 5 wrong tries even the right code is refused', async () => {
    const b = body('lock');
    await start(b);
    const code = sent.get(b.email)!;
    const first = await verify(b.email, wrong(code));
    expect(first.status).toBe(400);
    expect(first.body.message).toMatch(/4 tries left/);
    for (let i = 0; i < 4; i++) await verify(b.email, wrong(code));
    const locked = await verify(b.email, code);
    expect(locked.status).toBe(400);
    expect(locked.body.message).toMatch(/Too many wrong codes/);
    expect(await prisma.institution.findUnique({ where: { slug: b.slug } })).toBeNull();
  });

  it('parallel wrong guesses are all counted', async () => {
    const b = body('race');
    await start(b);
    const code = sent.get(b.email)!;
    await Promise.all(Array.from({ length: 8 }, () => verify(b.email, wrong(code))));
    const row = await prisma.pendingSignup.findUniqueOrThrow({ where: { email: b.email } });
    expect(row.attempts).toBeGreaterThanOrEqual(5);
    expect((await verify(b.email, code)).status).toBe(400);
  });

  it('expired code is refused', async () => {
    const b = body('exp');
    await start(b);
    await prisma.pendingSignup.update({ where: { email: b.email }, data: { expiresAt: new Date(Date.now() - 1000) } });
    const v = await verify(b.email, sent.get(b.email)!);
    expect(v.status).toBe(400);
    expect(v.body.message).toMatch(/expired/);
  });

  it('resend: blocked within 60 s; afterwards a new code works and the old one does not', async () => {
    const b = body('resend');
    await start(b);
    const oldCode = sent.get(b.email)!;
    const soon = await resend(b.email);
    expect(soon.status).toBe(429);
    await prisma.pendingSignup.update({ where: { email: b.email }, data: { lastSentAt: new Date(Date.now() - 61_000), attempts: 5 } });
    const again = await resend(b.email);
    expect(again.status).toBe(200);
    const newCode = sent.get(b.email)!;
    if (newCode !== oldCode) expect((await verify(b.email, oldCode)).status).toBe(400);
    const v = await verify(b.email, newCode);
    expect(v.status).toBe(201);
    await track(b.slug);
  });

  it('resend for an unknown email answers 200 and sends nothing', async () => {
    const calls = mailSpy.mock.calls.length;
    const r = await resend(email('nobody'), 'x'.repeat(43));
    expect(r.status).toBe(200);
    expect(mailSpy.mock.calls.length).toBe(calls);
  });

  it('submitting the form again replaces the old code', async () => {
    const b = body('again');
    await start(b);
    const first = sent.get(b.email)!;
    await prisma.pendingSignup.update({ where: { email: b.email }, data: { lastSentAt: new Date(Date.now() - 61_000) } });
    await start(b);
    const second = sent.get(b.email)!;
    if (first !== second) expect((await verify(b.email, first)).status).toBe(400);
    expect((await verify(b.email, second)).status).toBe(201);
    await track(b.slug);
  });

  it('blank EIIN → generated 8-digit school code starting with 9', async () => {
    const b = body('noeiin', { slug: '' });
    await start(b);
    const v = await verify(b.email, sent.get(b.email)!);
    expect(v.status).toBe(201);
    expect(v.body.data.slug).toMatch(/^9\d{7}$/);
    expect(v.body.data.generatedCode).toBe(true);
    await track(v.body.data.slug);
  });

  it('wantTrial → standard plan and a trial end date', async () => {
    const b = body('trial', { wantTrial: true });
    await start(b);
    const v = await verify(b.email, sent.get(b.email)!);
    expect(v.status).toBe(201);
    expect(v.body.data.trialEndsAt).toMatch(/^\d{4}-\d{2}-\d{2}/);
    expect(await track(b.slug)).toBe('standard');
  });

  it('mixed-case email verifies', async () => {
    const b = body('case', { email: `SU.Case.${stamp}@Test.Local` });
    await start(b);
    const lower = `su.case.${stamp}@test.local`;
    const v = await verify(`SU.CASE.${stamp}@test.local`, sent.get(lower)!);
    expect(v.status).toBe(201);
    await track(b.slug);
  });

  it('duplicate EIIN or email at step 1 → 409', async () => {
    const taken = body('dup');
    await start(taken);
    const v = await verify(taken.email, sent.get(taken.email)!);
    await track(v.body.data.slug);
    const dupSlug = await start(body('dup2', { slug: taken.slug }));
    expect(dupSlug.status).toBe(409);
    expect(dupSlug.body.message).toMatch(/already registered/);
    const dupEmail = await start({ ...body('dup3'), email: taken.email });
    expect(dupEmail.status).toBe(409);
    expect(dupEmail.body.message).toMatch(/already has an account/);
  });

  it('EIIN taken between step 1 and step 2 → 409 at verify, nothing half-made', async () => {
    const a = body('racea');
    const bb = body('raceb', { slug: a.slug });
    await start(a);
    await start(bb);
    expect((await verify(a.email, sent.get(a.email)!)).status).toBe(201);
    await track(a.slug);
    const lost = await verify(bb.email, sent.get(bb.email)!);
    expect(lost.status).toBe(409);
    expect(await prisma.user.findFirst({ where: { email: bb.email } })).toBeNull();
  });

  // ── Review fixes ──────────────────────────────────────────────────────────
  it('I1: the right code without this browser\'s token is refused', async () => {
    const b = body('tok');
    await start(b);
    const code = sent.get(b.email)!;
    expect((await verify(b.email, code, 'y'.repeat(43))).status).toBe(400);
    expect((await resend(b.email, 'y'.repeat(43))).status).toBe(400);
    expect((await verify(b.email, code)).status).toBe(201);
    await track(b.slug);
  });

  it('I1: someone re-submitting the form with the owner\'s email cannot be finished from the owner\'s browser', async () => {
    const owner = body('hijack');
    await start(owner);
    const ownerToken = tok(owner.email);
    await prisma.pendingSignup.update({ where: { email: owner.email }, data: { lastSentAt: new Date(Date.now() - 61_000) } });
    await start({ ...owner, password: 'Attacker99!', institutionName: 'Attacker School' }); // attacker; code B goes to owner
    const codeB = sent.get(owner.email)!;
    const v = await verify(owner.email, codeB, ownerToken); // owner types the newest code in their own tab
    expect(v.status).toBe(400);
    expect(await prisma.institution.findUnique({ where: { slug: owner.slug } })).toBeNull();
  });

  it('I2: tries add up across new codes (15 per email), so guessing runs out', async () => {
    const b = body('total');
    await start(b);
    for (let round = 0; round < 3; round++) {
      const code = sent.get(b.email)!;
      for (let i = 0; i < 5; i++) await verify(b.email, wrong(code));
      await prisma.pendingSignup.update({ where: { email: b.email }, data: { lastSentAt: new Date(Date.now() - 61_000) } });
      await resend(b.email);
    }
    const v = await verify(b.email, sent.get(b.email)!);
    expect(v.status).toBe(400);
    expect(v.body.message).toMatch(/try again tomorrow/);
  });

  it('I2: re-submitting the form does not reset the running total', async () => {
    const b = body('resub');
    await start(b);
    await prisma.pendingSignup.update({ where: { email: b.email }, data: { totalAttempts: 15, lastSentAt: new Date(Date.now() - 61_000) } });
    await start(b);
    const v = await verify(b.email, sent.get(b.email)!);
    expect(v.status).toBe(400);
    expect(v.body.message).toMatch(/try again tomorrow/);
  });

  it('I2: at most 10 codes per waiting sign-up', async () => {
    const b = body('cap');
    await start(b);
    await prisma.pendingSignup.update({ where: { email: b.email }, data: { codesSent: 10, lastSentAt: new Date(Date.now() - 61_000) } });
    const r = await resend(b.email);
    expect(r.status).toBe(429);
  });

  it('I2: a waiting sign-up older than 24 h cannot be finished', async () => {
    const b = body('old');
    await start(b);
    await prisma.pendingSignup.update({ where: { email: b.email }, data: { createdAt: new Date(Date.now() - 25 * 3_600_000) } });
    expect((await verify(b.email, sent.get(b.email)!)).status).toBe(400);
  });

  it('I3: a generated school code is not stored as an EIIN', async () => {
    const b = body('noeiin2', { slug: '' });
    await start(b);
    const v = await verify(b.email, sent.get(b.email)!);
    const inst = await prisma.institution.findUniqueOrThrow({ where: { slug: v.body.data.slug } });
    created.push(inst.id);
    expect(inst.eiin).toBeNull();
  });

  it('the right code sent twice at once: one school, the other answer is a clear 4xx', async () => {
    const b = body('double');
    await start(b);
    const code = sent.get(b.email)!;
    const [r1, r2] = await Promise.all([verify(b.email, code), verify(b.email, code)]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses[0]).toBe(201);
    expect([400, 409]).toContain(statuses[1]);
    const loser = r1.status === 201 ? r2 : r1;
    expect(loser.body.message).not.toMatch(/slug|P2002/i);
    await track(b.slug);
    expect(await prisma.institution.count({ where: { slug: b.slug } })).toBe(1);
  });

  it('bad password → 422 and no mail', async () => {
    const calls = mailSpy.mock.calls.length;
    const r = await start(body('badpw', { password: 'short' }));
    expect([400, 422]).toContain(r.status);
    expect(mailSpy.mock.calls.length).toBe(calls);
  });
});
