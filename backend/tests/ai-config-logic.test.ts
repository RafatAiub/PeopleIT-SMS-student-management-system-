// Track H: DB-free unit tests for the Bangla checker, AI settings precedence,
// caps, cost estimates and provider routing. Providers are replaced with
// jest.spyOn on aiProviders, so no test ever reaches a real AI API.

jest.mock('../src/config/prisma', () => ({ prisma: {} }));
jest.mock('../src/config/redis', () => ({ redis: {} }));
jest.mock('../src/utils/logger', () => ({ logger: { warn: jest.fn(), info: jest.fn(), debug: jest.fn(), error: jest.fn() } }));

import { betterBangla, checkBangla, hasMojibake, MIN_BANGLA_SHARE } from '../src/modules/ai/ai.quality';
import {
  capMessage,
  checkCap,
  dhakaMonthWindow,
  estimateCostUsd,
  parseTasks,
  resolveEffective,
  taskForFeature,
} from '../src/modules/ai/ai.settings.logic';
import { aiProviders, completeRouted, getAiConfig, planAttempts, AiProviderError, type CompletionResult } from '../src/modules/ai/ai.client';

describe('Bangla quality checker', () => {
  it('passes natural Bangla, including a few English terms', () => {
    const r = checkBangla('রহিম গণিতে খুব ভালো করেছে। তার GPA 5.00, নিয়মিত অনুশীলন চালিয়ে যেতে হবে।');
    expect(r.ok).toBe(true);
    expect(r.issue).toBeNull();
    expect(r.banglaShare).toBeGreaterThanOrEqual(MIN_BANGLA_SHARE);
  });

  it('fails an English answer to a Bangla request', () => {
    const r = checkBangla('Rahim did very well in mathematics this term and should keep practising.');
    expect(r).toMatchObject({ ok: false, issue: 'TOO_MUCH_LATIN', banglaLetters: 0 });
  });

  it('fails heavily mixed text below the threshold', () => {
    const r = checkBangla('Rahim is a good student who works hard ভালো ছাত্র');
    expect(r.ok).toBe(false);
    expect(r.issue).toBe('TOO_MUCH_LATIN');
  });

  it('flags mojibake even when the share looks fine', () => {
    expect(hasMojibake('à¦°à¦¹à¦¿à¦®')).toBe(true);
    expect(checkBangla('à¦°à¦¹à¦¿à¦® ভালো করেছে').issue).toBe('MOJIBAKE');
    expect(checkBangla('রহিম ভালো � করেছে, নিয়মিত পড়ে').issue).toBe('MOJIBAKE');
    expect(checkBangla('রহিম ???? করেছে, নিয়মিত পড়াশোনা করে').issue).toBe('MOJIBAKE');
    expect(hasMojibake('রহিম ভালো করেছে?')).toBe(false);
  });

  it('treats empty text as a failure and very short text as a pass', () => {
    expect(checkBangla('   ')).toMatchObject({ ok: false, issue: 'EMPTY' });
    expect(checkBangla(null)).toMatchObject({ ok: false, issue: 'EMPTY' });
    expect(checkBangla('A+').ok).toBe(true);
  });

  it('picks the better of two attempts', () => {
    const en = checkBangla('This is entirely English text for the parent.');
    const bn = checkBangla('এটি সম্পূর্ণ বাংলা লেখা, অভিভাবকের জন্য।');
    const mixed = checkBangla('Rahim is good at math ভালো ছাত্র সে');
    expect(betterBangla(en, bn)).toBe('b');
    expect(betterBangla(bn, en)).toBe('a');
    expect(betterBangla(en, mixed)).toBe('b');
  });
});

describe('AI settings precedence, caps and costs', () => {
  it('maps features to tasks', () => {
    expect(taskForFeature('report_comment')).toBe('REPORT_COMMENT');
    expect(taskForFeature('guardian_chat')).toBe('CHAT');
    expect(taskForFeature('knowledge_ask')).toBe('CHAT');
    expect(taskForFeature('dashboard_insights')).toBe('GENERAL');
  });

  it('drops unknown tasks, bad providers and unsafe model ids when parsing', () => {
    const t = parseTasks({
      CHAT: { enabled: false, provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
      REPORT_COMMENT: { enabled: true, provider: 'evil', model: 'x' },
      TRANSLATION: { enabled: true, provider: 'gemini', model: 'bad model; drop table' },
      NOPE: { enabled: true },
    });
    expect(t.CHAT).toEqual({ enabled: false, provider: 'openrouter', model: 'google/gemma-4-31b-it:free' });
    expect(t.REPORT_COMMENT).toEqual({ enabled: true, provider: 'auto', model: null });
    expect(t.TRANSLATION).toEqual({ enabled: true, provider: 'gemini', model: null });
    expect((t as Record<string, unknown>).NOPE).toBeUndefined();
  });

  it('school overrides platform per task; caps take the lower value', () => {
    const eff = resolveEffective(
      { tasks: { CHAT: { enabled: false, provider: 'auto' }, REPORT_COMMENT: { enabled: true, provider: 'gemini', model: 'gemini-flash-lite-latest' } }, monthlyRequestCap: 100, monthlyTokenCap: null },
      { tasks: { CHAT: { enabled: true, provider: 'openrouter', model: null } }, monthlyRequestCap: 500, monthlyTokenCap: 20000 },
    );
    expect(eff.tasks.CHAT).toEqual({ enabled: true, provider: 'openrouter', model: null });
    expect(eff.tasks.REPORT_COMMENT.provider).toBe('gemini');
    expect(eff.tasks.LESSON_PLAN).toEqual({ enabled: true, provider: 'auto', model: null });
    expect(eff.monthlyRequestCap).toBe(100);
    expect(eff.monthlyTokenCap).toBe(20000);
    expect(resolveEffective(null, null).monthlyRequestCap).toBeNull();
  });

  it('checks caps and words the error for a school admin', () => {
    expect(checkCap({ monthlyRequestCap: null, monthlyTokenCap: null }, { requests: 9999, tokens: 9e9 })).toEqual({ ok: true });
    expect(checkCap({ monthlyRequestCap: 10, monthlyTokenCap: null }, { requests: 9, tokens: 0 })).toEqual({ ok: true });
    const c = checkCap({ monthlyRequestCap: 10, monthlyTokenCap: null }, { requests: 10, tokens: 0 });
    expect(c).toEqual({ ok: false, kind: 'requests', used: 10, cap: 10 });
    const tok = checkCap({ monthlyRequestCap: null, monthlyTokenCap: 1000 }, { requests: 1, tokens: 1200 });
    expect(tok).toMatchObject({ ok: false, kind: 'tokens' });
    if (!c.ok) {
      const msg = capMessage(c, new Date('2026-12-31T18:00:00Z'));
      expect(msg).toMatch(/used this month's AI allowance \(10 AI requests\)/);
      expect(msg).toMatch(/resets on 1 January/);
    }
  });

  it('uses the Dhaka calendar month', () => {
    // 2026-11-30 19:00 UTC is already 1 December in Dhaka.
    const w = dhakaMonthWindow(new Date('2026-11-30T19:00:00Z'));
    expect(w.period).toBe('2026-12');
    expect(w.start.toISOString()).toBe('2026-11-30T18:00:00.000Z');
    expect(w.end.toISOString()).toBe('2026-12-31T18:00:00.000Z');
  });

  it('estimates cost: free models are 0, Claude uses its price list', () => {
    expect(estimateCostUsd('openrouter', 'openrouter:google/gemma-4-31b-it:free', 5000, 5000)).toBe(0);
    expect(estimateCostUsd('anthropic', 'anthropic:claude-haiku-4-5', 1_000_000, 0)).toBe(1);
    expect(estimateCostUsd('anthropic', 'anthropic:claude-haiku-4-5', 0, 1_000_000)).toBe(5);
    expect(estimateCostUsd('anthropic', 'anthropic:claude-sonnet-5', 1000, 1000)).toBeCloseTo(0.012, 6);
    expect(estimateCostUsd('template', null, 100, 100)).toBe(0);
    expect(estimateCostUsd('anthropic', 'anthropic:some-new-model', 1_000_000, 0)).toBe(1); // provider fallback, never hidden
  });
});

describe('Provider routing (mocked providers)', () => {
  const saved = { ...process.env };
  const ok = (provider: 'anthropic' | 'openrouter' | 'gemini', text: string, model = 'm'): CompletionResult => ({
    text,
    provider,
    model: `${provider}:${model}`,
    inputTokens: 10,
    outputTokens: 20,
  });

  beforeEach(() => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.OPENROUTER_API_KEY = 'test-openrouter';
    process.env.GEMINI_API_KEY = 'test-gemini';
  });
  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...saved };
  });

  it('puts the chosen provider/model first, then the default order', () => {
    const cfg = getAiConfig();
    expect(planAttempts(cfg, null)).toEqual([{ provider: 'openrouter' }, { provider: 'gemini' }]);
    expect(planAttempts(cfg, { provider: 'gemini', model: 'gemini-x' })).toEqual([
      { provider: 'gemini', model: 'gemini-x' },
      { provider: 'openrouter' },
      { provider: 'gemini' },
    ]);
    expect(planAttempts(cfg, { provider: 'gemini' })).toEqual([{ provider: 'gemini' }, { provider: 'openrouter' }]);
    // A provider without a key on the server is skipped.
    expect(planAttempts(cfg, { provider: 'anthropic', model: 'claude-haiku-4-5' })).toEqual([{ provider: 'openrouter' }, { provider: 'gemini' }]);
  });

  it('falls through to the next provider on failure and logs both attempts', async () => {
    jest.spyOn(aiProviders, 'openrouter').mockRejectedValue(new AiProviderError('OpenRouter rate limit reached', 'RATE_LIMITED'));
    const gem = jest.spyOn(aiProviders, 'gemini').mockResolvedValue(ok('gemini', 'Good progress.'));
    const r = await completeRouted({ system: 's', prompt: 'p' });
    expect(r.text).toBe('Good progress.');
    expect(gem).toHaveBeenCalledTimes(1);
    expect(r.attempts.map((a) => [a.provider, a.success, a.errorCode])).toEqual([
      ['openrouter', false, 'RATE_LIMITED'],
      ['gemini', true, null],
    ]);
    expect(r.qualityFlag).toBeNull();
  });

  it('retries once with the next provider when Bangla output fails the check', async () => {
    jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(ok('openrouter', 'Rahim did very well in mathematics this term.'));
    jest.spyOn(aiProviders, 'gemini').mockResolvedValue(ok('gemini', 'রহিম এই টার্মে গণিতে খুব ভালো করেছে।'));
    const r = await completeRouted({ system: 's', prompt: 'p', language: 'bn' });
    expect(r.provider).toBe('gemini');
    expect(r.qualityFlag).toBe('BN_RETRIED');
    expect(r.attempts.map((a) => a.qualityFlag)).toEqual(['BN_LOW', 'BN_OK']);
  });

  it('retries only once and returns the better answer flagged BN_LOW', async () => {
    process.env.ANTHROPIC_API_KEY = 'test-anthropic';
    const anth = jest.spyOn(aiProviders, 'anthropic').mockResolvedValue(ok('anthropic', 'Entirely English answer for the parent here.'));
    const or = jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(ok('openrouter', 'Rahim is good at math ভালো ছাত্র সে'));
    const gem = jest.spyOn(aiProviders, 'gemini').mockResolvedValue(ok('gemini', 'রহিম ভালো করেছে।'));
    const r = await completeRouted({ system: 's', prompt: 'p', language: 'bn' });
    expect(anth).toHaveBeenCalledTimes(1);
    expect(or).toHaveBeenCalledTimes(1);
    expect(gem).not.toHaveBeenCalled();
    expect(r.provider).toBe('openrouter'); // higher Bangla share of the two
    expect(r.qualityFlag).toBe('BN_LOW');
  });

  it('does not check English output', async () => {
    jest.spyOn(aiProviders, 'openrouter').mockResolvedValue(ok('openrouter', 'Plain English.'));
    const r = await completeRouted({ system: 's', prompt: 'p', language: 'en' });
    expect(r.qualityFlag).toBeNull();
    expect(r.attempts).toHaveLength(1);
  });

  it('throws with the attempts attached when every provider fails', async () => {
    jest.spyOn(aiProviders, 'openrouter').mockRejectedValue(new AiProviderError('x', 'TIMEOUT'));
    jest.spyOn(aiProviders, 'gemini').mockRejectedValue(new AiProviderError('Gemini rejected the API key', 'AUTH'));
    await expect(completeRouted({ system: 's', prompt: 'p' })).rejects.toMatchObject({ code: 'AUTH', attempts: [{ provider: 'openrouter' }, { provider: 'gemini' }] });
  });
});
