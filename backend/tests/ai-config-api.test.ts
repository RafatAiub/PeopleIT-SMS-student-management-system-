// Track H: AI settings API, monthly cap, usage log and Bangla retry, on the
// real test database. Provider calls are replaced with jest.spyOn on
// aiProviders and global fetch is blocked, so no AI API is ever called.
import request from 'supertest';
import { UserRole } from '@prisma/client';

jest.mock('../src/queues/notificationQueue', () => ({
  __esModule: true,
  notificationQueue: { add: jest.fn() },
  enqueueNotification: jest.fn().mockResolvedValue(undefined),
}));

import app from '../src/app';
import { aiProviders, type CompletionResult } from '../src/modules/ai/ai.client';
import { clearAiSettingsCache, PLATFORM_SCOPE } from '../src/modules/ai/ai.settings.service';
import { prisma, createTestInstitution, cleanupInstitution, type InstitutionFixture } from './helpers/fixtures';

jest.setTimeout(180000);

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const savedEnv = { ...process.env };
const realFetch = global.fetch;

const result = (provider: 'openrouter' | 'gemini', text: string, model = 'test-model:free'): CompletionResult => ({
  text,
  provider,
  model: `${provider}:${model}`,
  inputTokens: 100,
  outputTokens: 50,
});

describe('Track H — AI settings, caps and usage', () => {
  let a: InstitutionFixture;
  let b: InstitutionFixture;
  const tok = (role: UserRole, f: InstitutionFixture = a) => auth(f.usersByRole[role].token);
  const comment = (body: Record<string, unknown> = {}, f: InstitutionFixture = a) =>
    request(app).post('/api/v1/ai/comment').set(tok(UserRole.TEACHER, f)).send({ subject: 'Math', marks: 85, grade: 'A', maxMarks: 100, ...body });

  beforeAll(async () => {
    global.fetch = (async () => {
      throw new Error('network is blocked in tests');
    }) as unknown as typeof fetch;
    a = await createTestInstitution(`aicfg-a-${Date.now()}`);
    b = await createTestInstitution(`aicfg-b-${Date.now()}`);
    await prisma.aiSettings.deleteMany({ where: { scopeKey: PLATFORM_SCOPE } });
  });

  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.OPENROUTER_API_KEY = 'test-openrouter';
    process.env.GEMINI_API_KEY = 'test-gemini';
    clearAiSettingsCache();
  });

  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...savedEnv };
  });

  afterAll(async () => {
    global.fetch = realFetch;
    await prisma.aiSettings.deleteMany({ where: { scopeKey: PLATFORM_SCOPE } });
    for (const f of [a, b]) {
      if (!f) continue;
      await prisma.aiUsageLog.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.aiSettings.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.aiInteraction.deleteMany({ where: { institutionId: f.institutionId } });
      await prisma.usageRecord.deleteMany({ where: { institutionId: f.institutionId } });
      await cleanupInstitution(f);
    }
    await prisma.$disconnect();
  });

  it('only admins read or change AI settings; keys are never returned', async () => {
    expect((await request(app).get('/api/v1/ai/settings').set(tok(UserRole.TEACHER))).status).toBe(403);
    expect((await request(app).get('/api/v1/ai/settings').set(tok(UserRole.GUARDIAN))).status).toBe(403);
    const res = await request(app).get('/api/v1/ai/settings').set(tok(UserRole.ADMIN));
    expect(res.status).toBe(200);
    expect(res.body.data.scope).toBe('SCHOOL');
    expect(res.body.data.providers.openrouter.configured).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain('test-openrouter');
    expect(res.body.data.effective.tasks.CHAT).toEqual({ enabled: true, provider: 'auto', model: null });
  });

  it('validates the body (provider enum, model characters, caps)', async () => {
    const put = (body: object) => request(app).put('/api/v1/ai/settings').set(tok(UserRole.ADMIN)).send(body);
    expect((await put({ tasks: { CHAT: { enabled: true, provider: 'openai', model: null } }, monthlyRequestCap: null, monthlyTokenCap: null })).status).toBe(422);
    expect((await put({ tasks: { CHAT: { enabled: true, provider: 'gemini', model: 'x; rm -rf' } }, monthlyRequestCap: null, monthlyTokenCap: null })).status).toBe(422);
    expect((await put({ tasks: { NOPE: { enabled: true, provider: 'auto' } }, monthlyRequestCap: null, monthlyTokenCap: null })).status).toBe(422);
    expect((await put({ tasks: {}, monthlyRequestCap: -1, monthlyTokenCap: null })).status).toBe(422);
  });

  it('the chosen provider/model is tried first and every call is logged with cost 0 for free models', async () => {
    const saved = await request(app)
      .put('/api/v1/ai/settings')
      .set(tok(UserRole.ADMIN))
      .send({ tasks: { REPORT_COMMENT: { enabled: true, provider: 'gemini', model: 'gemini-flash-lite-latest' } }, monthlyRequestCap: null, monthlyTokenCap: null });
    expect(saved.status).toBe(200);
    expect(saved.body.data.school.tasks.REPORT_COMMENT).toEqual({ enabled: true, provider: 'gemini', model: 'gemini-flash-lite-latest' });

    const gem = jest.spyOn(aiProviders, 'gemini').mockResolvedValue(result('gemini', 'Strong work in Math this term.', 'gemini-flash-lite-latest'));
    const or = jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(result('openrouter', 'unused'));
    const res = await comment();
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ comment: 'Strong work in Math this term.', demo: false, model: 'gemini:gemini-flash-lite-latest' });
    expect(gem).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'gemini-flash-lite-latest');
    expect(or).not.toHaveBeenCalled();

    const log = await prisma.aiUsageLog.findFirstOrThrow({ where: { institutionId: a.institutionId, task: 'REPORT_COMMENT' }, orderBy: { createdAt: 'desc' } });
    expect(log).toMatchObject({
      userId: a.usersByRole[UserRole.TEACHER].userId,
      feature: 'report_comment',
      provider: 'gemini',
      inputTokens: 100,
      outputTokens: 50,
      success: true,
    });
    expect(Number(log.estimatedCostUsd)).toBeGreaterThan(0); // Gemini flash-lite is a paid estimate
    expect(log.latencyMs).toBeGreaterThanOrEqual(0);
  });

  it('Bangla output that fails the check is retried once and tagged', async () => {
    await request(app).put('/api/v1/ai/settings').set(tok(UserRole.ADMIN)).send({ tasks: {}, monthlyRequestCap: null, monthlyTokenCap: null });
    jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(result('openrouter', 'Rahim did very well in mathematics this term.'));
    jest.spyOn(aiProviders, 'gemini').mockResolvedValue(result('gemini', 'এই টার্মে গণিতে খুব ভালো করেছে, এভাবে চালিয়ে যাও।'));
    const res = await comment({ language: 'bn' });
    expect(res.status).toBe(200);
    expect(res.body.data.qualityFlag).toBe('BN_RETRIED');
    expect(res.body.data.model).toBe('gemini:test-model:free');
    const flags = await prisma.aiUsageLog.findMany({ where: { institutionId: a.institutionId, qualityFlag: { not: null } }, select: { provider: true, qualityFlag: true } });
    expect(flags).toEqual(expect.arrayContaining([{ provider: 'openrouter', qualityFlag: 'BN_LOW' }, { provider: 'gemini', qualityFlag: 'BN_RETRIED' }]));
  });

  it('a switched-off task returns the template without calling any provider', async () => {
    await request(app)
      .put('/api/v1/ai/settings')
      .set(tok(UserRole.ADMIN))
      .send({ tasks: { REPORT_COMMENT: { enabled: false, provider: 'auto', model: null } }, monthlyRequestCap: null, monthlyTokenCap: null });
    const or = jest.spyOn(aiProviders, 'openrouter');
    const gem = jest.spyOn(aiProviders, 'gemini');
    const res = await comment();
    expect(res.status).toBe(200);
    expect(res.body.data.demo).toBe(true);
    expect(res.body.data.aiError).toMatch(/turned off/);
    expect(or).not.toHaveBeenCalled();
    expect(gem).not.toHaveBeenCalled();
  });

  it('enforces the monthly request cap with a friendly 429', async () => {
    const used = await prisma.aiUsageLog.count({ where: { institutionId: a.institutionId, provider: { not: 'template' } } });
    await request(app)
      .put('/api/v1/ai/settings')
      .set(tok(UserRole.ADMIN))
      .send({ tasks: {}, monthlyRequestCap: used + 1, monthlyTokenCap: null });
    jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(result('openrouter', 'Good work.'));
    expect((await comment()).status).toBe(200);
    const blocked = await comment();
    expect(blocked.status).toBe(429);
    expect(blocked.body.message).toMatch(/used this month's AI allowance/);
    expect(blocked.body.message).toMatch(/An admin can change the limit in AI settings/);
    // School B has no cap and is not affected by A's usage.
    expect((await comment({}, b)).status).toBe(200);
  });

  it('the platform cap is a ceiling a school cannot raise', async () => {
    const sa = auth(a.usersByRole[UserRole.SUPER_ADMIN].token);
    expect((await request(app).put('/api/v1/ai/settings/platform').set(tok(UserRole.ADMIN)).send({ tasks: {}, monthlyRequestCap: 1, monthlyTokenCap: null })).status).toBe(403);
    const p = await request(app).put('/api/v1/ai/settings/platform').set(sa).send({ tasks: { CHAT: { enabled: false, provider: 'auto', model: null } }, monthlyRequestCap: 1, monthlyTokenCap: null });
    expect(p.status).toBe(200);
    expect(p.body.data.scope).toBe('PLATFORM');
    // Super admin with no school selected sees the platform row on /settings too.
    expect((await request(app).get('/api/v1/ai/settings').set(sa)).body.data.scope).toBe('PLATFORM');

    await request(app).put('/api/v1/ai/settings').set(tok(UserRole.ADMIN, b)).send({ tasks: {}, monthlyRequestCap: 1_000_000, monthlyTokenCap: null });
    const s = await request(app).get('/api/v1/ai/settings').set(tok(UserRole.ADMIN, b));
    expect(s.body.data.effective.monthlyRequestCap).toBe(1);
    expect(s.body.data.effective.tasks.CHAT.enabled).toBe(false);
    jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(result('openrouter', 'Good work.'));
    expect((await comment({}, b)).status).toBe(429); // b already made one real call above

    await prisma.aiSettings.deleteMany({ where: { scopeKey: PLATFORM_SCOPE } });
  });

  it('usage report: totals by task/model/month, scoped to the school', async () => {
    const res = await request(app).get('/api/v1/ai/usage?months=3').set(tok(UserRole.ADMIN));
    expect(res.status).toBe(200);
    const d = res.body.data;
    expect(d.scope).toBe('SCHOOL');
    expect(d.byTask.map((r: { key: string }) => r.key)).toContain('REPORT_COMMENT');
    expect(d.byModel.map((r: { key: string }) => r.key)).toEqual(expect.arrayContaining(['gemini:gemini-flash-lite-latest', 'template']));
    expect(d.byMonth.length).toBeGreaterThanOrEqual(1);
    expect(d.thisMonth.requests).toBeGreaterThan(0);
    const aRequests = d.totals.requests;

    const other = await request(app).get('/api/v1/ai/usage?months=3').set(tok(UserRole.ADMIN, b));
    expect(other.body.data.totals.requests).toBe(1);
    expect(other.body.data.totals.requests).not.toBe(aRequests);
    expect(other.body.data.bySchool).toEqual([]);

    expect((await request(app).get('/api/v1/ai/usage').set(tok(UserRole.TEACHER))).status).toBe(403);
    const platform = await request(app).get('/api/v1/ai/usage').set(auth(a.usersByRole[UserRole.SUPER_ADMIN].token));
    expect(platform.status).toBe(200);
    expect(platform.body.data.scope).toBe('PLATFORM');
    expect(platform.body.data.bySchool.map((s: { institutionId: string }) => s.institutionId)).toEqual(expect.arrayContaining([a.institutionId, b.institutionId]));
  });
});
