// =============================================================================
// aiClient — the single server-side gateway to a language model.
//
// Provider order for every generation:
//   1. Anthropic Claude  (ANTHROPIC_API_KEY; model AI_MODEL / AI_MODEL_ADVANCED)
//   2. OpenRouter        (OPENROUTER_API_KEY; OPENROUTER_MODELS = comma list, tried in order by OpenRouter)
//   3. Google Gemini     (GEMINI_API_KEY; model GEMINI_MODEL)
//   4. Demo mode         — the caller's deterministic template, built from the
//                          institution's real data, returned with demo: true.
//
// An Anthropic auth failure (401/403) puts Anthropic in a 10-minute cooldown
// (logged once, never the key) so requests go straight to Gemini meanwhile.
// Any other Anthropic failure falls through to Gemini for that request. If
// every configured provider fails, the template is returned (demo: true) with
// `aiError` explaining why — a provider hiccup never breaks the screen.
//
// Track H: each task (lesson plan, question paper, report comment, translation,
// chat, general) can name its own provider/model and be switched off in AI
// settings (ai.settings.service.ts); the chosen one is tried first, then the
// order above. Bangla output is checked (ai.quality.ts) and retried once on
// the next provider/model. Every provider attempt goes to AiUsageLog.
//
// Every generation is logged to AiInteraction + UsageRecord(AI_CALL), with
// the provider+model actually used (e.g. "gemini:gemini-flash-lite-latest").
// Those tables arrive with the (not-yet-applied) Wave C migration, so logging
// failures are swallowed and never affect the response.
// =============================================================================

import Anthropic from '@anthropic-ai/sdk';
import { UsageMetric } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { logger } from '../../utils/logger';
import { betterBangla, checkBangla, type BanglaCheck } from './ai.quality';
import { taskForFeature, type AiTask } from './ai.settings.logic';
import { assertWithinAiCap, getEffectiveAiSettings, recordAiUsage } from './ai.settings.service';

export const DEFAULT_MODEL = 'claude-haiku-4-5';
export const DEFAULT_ADVANCED_MODEL = 'claude-sonnet-5';
export const DEFAULT_GEMINI_MODEL = 'gemini-flash-lite-latest';
// Free OpenRouter models change often; override with OPENROUTER_MODELS. OpenRouter
// falls through this list on its side when a model is down or rate-limited.
export const DEFAULT_OPENROUTER_MODELS = [
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3-ultra-550b-a55b:free',
  'meta/muse-ember-1.1:free',
];

export type AiProvider = 'anthropic' | 'openrouter' | 'gemini';

export interface AiConfig {
  /** At least one provider has a key. */
  configured: boolean;
  anthropicConfigured: boolean;
  openrouterConfigured: boolean;
  openrouterModels: string[];
  geminiConfigured: boolean;
  /** Anthropic is configured but cooling down after an auth failure. */
  anthropicCoolingDown: boolean;
  model: string;
  advancedModel: string;
  geminiModel: string;
  timeoutMs: number;
  maxRetries: number;
}

const ANTHROPIC_COOLDOWN_MS = 10 * 60 * 1000;
let anthropicUnavailableUntil = 0;

export function getAiConfig(): AiConfig {
  const timeout = Number(process.env.AI_TIMEOUT_MS);
  const retries = Number(process.env.AI_MAX_RETRIES);
  const anthropicConfigured = Boolean(process.env.ANTHROPIC_API_KEY?.trim());
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY?.trim());
  const openrouterConfigured = Boolean(process.env.OPENROUTER_API_KEY?.trim());
  const orModels = (process.env.OPENROUTER_MODELS ?? '').split(',').map((m) => m.trim()).filter(Boolean);
  return {
    configured: anthropicConfigured || openrouterConfigured || geminiConfigured,
    anthropicConfigured,
    openrouterConfigured,
    openrouterModels: orModels.length ? orModels : DEFAULT_OPENROUTER_MODELS,
    geminiConfigured,
    anthropicCoolingDown: anthropicConfigured && Date.now() < anthropicUnavailableUntil,
    model: process.env.AI_MODEL?.trim() || DEFAULT_MODEL,
    advancedModel: process.env.AI_MODEL_ADVANCED?.trim() || DEFAULT_ADVANCED_MODEL,
    geminiModel: process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL,
    timeoutMs: Number.isFinite(timeout) && timeout > 0 ? timeout : 30_000,
    maxRetries: Number.isFinite(retries) && retries >= 0 ? Math.min(retries, 5) : 2,
  };
}

/** Which provider a request would try first right now (for the status banner). */
export function activeProvider(cfg = getAiConfig()): { provider: AiProvider; model: string } | null {
  if (cfg.anthropicConfigured && !cfg.anthropicCoolingDown) return { provider: 'anthropic', model: cfg.model };
  if (cfg.openrouterConfigured) return { provider: 'openrouter', model: cfg.openrouterModels[0] };
  if (cfg.geminiConfigured) return { provider: 'gemini', model: cfg.geminiModel };
  return null;
}

let cachedClient: { key: string; client: Anthropic } | null = null;

function getAnthropicClient(cfg: AiConfig): Anthropic {
  const key = process.env.ANTHROPIC_API_KEY!.trim();
  if (!cachedClient || cachedClient.key !== key) {
    cachedClient = { key, client: new Anthropic({ apiKey: key, timeout: cfg.timeoutMs, maxRetries: cfg.maxRetries }) };
  }
  return cachedClient.client;
}

export class AiProviderError extends Error {
  constructor(
    message: string,
    public readonly code: 'RATE_LIMITED' | 'AUTH' | 'BAD_REQUEST' | 'TIMEOUT' | 'CONNECTION' | 'REFUSED' | 'EMPTY' | 'API' | 'NOT_CONFIGURED',
  ) {
    super(message);
    this.name = 'AiProviderError';
  }
}

export interface CompletionResult {
  text: string;
  provider: AiProvider;
  /** Provider-qualified model id, e.g. "anthropic:claude-haiku-4-5". */
  model: string;
  inputTokens: number;
  outputTokens: number;
}

interface CompletionRequest {
  system: string;
  prompt: string;
  maxTokens?: number;
  advanced?: boolean;
}

/**
 * Claude via the official SDK. The system prompt is a cacheable block (stable
 * instructions first, volatile data in the user turn) so repeated calls can
 * reuse the prompt cache once prompts exceed the model's minimum cacheable length.
 */
async function completeAnthropic(cfg: AiConfig, opts: CompletionRequest, modelOverride?: string): Promise<CompletionResult> {
  const model = modelOverride || (opts.advanced ? cfg.advancedModel : cfg.model);
  // Models other than Haiku run adaptive thinking by default, which shares the
  // max_tokens budget — give them headroom so short answers aren't cut off.
  const base = opts.maxTokens ?? 800;
  const maxTokens = /haiku/.test(model) ? base : Math.max(base * 4, 4000);

  let response: Anthropic.Message;
  try {
    response = await getAnthropicClient(cfg).messages.create({
      model,
      max_tokens: maxTokens,
      system: [{ type: 'text', text: opts.system, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: opts.prompt }],
    });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw new AiProviderError('Anthropic rate limit reached', 'RATE_LIMITED');
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      throw new AiProviderError('Anthropic rejected the API key', 'AUTH');
    }
    if (error instanceof Anthropic.BadRequestError || error instanceof Anthropic.NotFoundError) {
      throw new AiProviderError(`Anthropic rejected the request: ${error.message}`, 'BAD_REQUEST');
    }
    if (error instanceof Anthropic.APIConnectionTimeoutError) throw new AiProviderError('Anthropic timed out', 'TIMEOUT');
    if (error instanceof Anthropic.APIConnectionError) throw new AiProviderError('Could not reach Anthropic', 'CONNECTION');
    if (error instanceof Anthropic.APIError) throw new AiProviderError(`Anthropic error (${error.status ?? 'unknown'})`, 'API');
    throw error;
  }

  if (response.stop_reason === 'refusal') throw new AiProviderError('The Claude model declined this request', 'REFUSED');
  const text = response.content
    .filter((b): b is Anthropic.TextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('')
    .trim();
  if (!text) throw new AiProviderError('Claude returned no text', 'EMPTY');

  return {
    text,
    provider: 'anthropic',
    model: `anthropic:${response.model}`,
    inputTokens:
      response.usage.input_tokens + (response.usage.cache_read_input_tokens ?? 0) + (response.usage.cache_creation_input_tokens ?? 0),
    outputTokens: response.usage.output_tokens,
  };
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
  error?: { message?: string };
}

/** Gemini via the REST generateContent endpoint (key in the x-goog-api-key header, never the URL). */
async function completeGemini(cfg: AiConfig, opts: CompletionRequest, modelOverride?: string): Promise<CompletionResult> {
  const model = modelOverride || cfg.geminiModel;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: { maxOutputTokens: Math.max(opts.maxTokens ?? 800, 256) * 2 },
  });

  let lastError: AiProviderError | null = null;
  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY!.trim() },
        body,
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as GeminiResponse;
      if (!res.ok) {
        if (res.status === 401 || res.status === 403) throw new AiProviderError('Gemini rejected the API key', 'AUTH');
        if (res.status === 400 || res.status === 404) throw new AiProviderError(`Gemini rejected the request (${res.status})`, 'BAD_REQUEST');
        // 429 / 5xx are retryable
        lastError = new AiProviderError(res.status === 429 ? 'Gemini rate limit reached' : `Gemini error (${res.status})`, res.status === 429 ? 'RATE_LIMITED' : 'API');
        if (attempt < cfg.maxRetries) {
          await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
          continue;
        }
        throw lastError;
      }
      if (json.promptFeedback?.blockReason) throw new AiProviderError('The Gemini model declined this request', 'REFUSED');
      const cand = json.candidates?.[0];
      if (cand?.finishReason === 'SAFETY' || cand?.finishReason === 'PROHIBITED_CONTENT') {
        throw new AiProviderError('The Gemini model declined this request', 'REFUSED');
      }
      const text = (cand?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
      if (!text) throw new AiProviderError('Gemini returned no text', 'EMPTY');
      return {
        text,
        provider: 'gemini',
        model: `gemini:${model}`,
        inputTokens: json.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: json.usageMetadata?.candidatesTokenCount ?? 0,
      };
    } catch (error) {
      if (error instanceof AiProviderError) throw error;
      if ((error as Error).name === 'AbortError') {
        lastError = new AiProviderError('Gemini timed out', 'TIMEOUT');
      } else {
        lastError = new AiProviderError('Could not reach Gemini', 'CONNECTION');
      }
      if (attempt >= cfg.maxRetries) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new AiProviderError('Gemini request failed', 'API');
}

interface OpenRouterResponse {
  model?: string;
  choices?: { message?: { content?: string | null }; finish_reason?: string | null }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
  error?: { message?: string; code?: number };
}

/** OpenRouter's OpenAI-compatible chat API. `models` lets OpenRouter fall back across the list. */
async function completeOpenRouter(cfg: AiConfig, opts: CompletionRequest, modelOverride?: string): Promise<CompletionResult> {
  const models = modelOverride ? [modelOverride] : cfg.openrouterModels;
  const body = JSON.stringify({
    model: models[0],
    models,
    messages: [
      { role: 'system', content: opts.system },
      { role: 'user', content: opts.prompt },
    ],
    // Many free models "think" first; keep that short and out of the reply so
    // the visible answer isn't starved of tokens.
    max_tokens: Math.max(opts.maxTokens ?? 800, 256) * 4,
    reasoning: { effort: 'low', exclude: true },
  });

  let lastError: AiProviderError | null = null;
  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.max(cfg.timeoutMs, 60_000));
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENROUTER_API_KEY!.trim()}`,
          'X-Title': 'PeopleNIT SMS',
          ...(process.env.APP_URL ? { 'HTTP-Referer': process.env.APP_URL } : {}),
        },
        body,
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => ({}))) as OpenRouterResponse;
      if (!res.ok || json.error) {
        const status = res.ok ? json.error?.code ?? 500 : res.status;
        if (status === 401 || status === 403) throw new AiProviderError('OpenRouter rejected the API key', 'AUTH');
        if (status === 400 || status === 404) {
          // OpenRouter's reason (e.g. an unknown/retired model id) — never contains the key.
          const reason = (json.error?.message ?? '').slice(0, 200);
          throw new AiProviderError(`OpenRouter rejected the request (${status})${reason ? `: ${reason}` : ''}`, 'BAD_REQUEST');
        }
        lastError = new AiProviderError(status === 429 ? 'OpenRouter rate limit reached' : `OpenRouter error (${status})`, status === 429 ? 'RATE_LIMITED' : 'API');
        if (attempt < cfg.maxRetries) {
          await new Promise((r) => setTimeout(r, 700 * 2 ** attempt));
          continue;
        }
        throw lastError;
      }
      const choice = json.choices?.[0];
      if (choice?.finish_reason === 'content_filter') throw new AiProviderError('The model declined this request', 'REFUSED');
      const text = (choice?.message?.content ?? '').trim();
      if (!text) throw new AiProviderError('OpenRouter returned no text', 'EMPTY');
      return {
        text,
        provider: 'openrouter',
        model: `openrouter:${json.model ?? models[0]}`,
        inputTokens: json.usage?.prompt_tokens ?? 0,
        outputTokens: json.usage?.completion_tokens ?? 0,
      };
    } catch (error) {
      if (error instanceof AiProviderError) throw error;
      lastError = new AiProviderError((error as Error).name === 'AbortError' ? 'OpenRouter timed out' : 'Could not reach OpenRouter', (error as Error).name === 'AbortError' ? 'TIMEOUT' : 'CONNECTION');
      if (attempt >= cfg.maxRetries) throw lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError ?? new AiProviderError('OpenRouter request failed', 'API');
}

/**
 * The provider calls, behind one object so tests can replace them with
 * jest.spyOn(aiProviders, 'openrouter') and never touch the network.
 */
export const aiProviders: Record<AiProvider, (cfg: AiConfig, opts: CompletionRequest, model?: string) => Promise<CompletionResult>> = {
  anthropic: completeAnthropic,
  openrouter: completeOpenRouter,
  gemini: completeGemini,
};

const DEFAULT_ORDER: AiProvider[] = ['anthropic', 'openrouter', 'gemini'];

export interface AiRoute {
  provider: 'auto' | AiProvider;
  /** Model id for that provider; null/undefined = the provider's env default. */
  model?: string | null;
}

export interface PlannedAttempt {
  provider: AiProvider;
  model?: string;
}

function providerAvailable(cfg: AiConfig, p: AiProvider): boolean {
  if (p === 'anthropic') return cfg.anthropicConfigured && !cfg.anthropicCoolingDown;
  if (p === 'openrouter') return cfg.openrouterConfigured;
  return cfg.geminiConfigured;
}

/**
 * Attempt order: the task's chosen provider/model first (when its key is
 * configured), then the default chain Anthropic → OpenRouter → Gemini. A
 * chosen OpenRouter model is followed by OpenRouter's default list, so a
 * retry can move to the next model as well as the next provider.
 */
export function planAttempts(cfg: AiConfig, route?: AiRoute | null): PlannedAttempt[] {
  const plan: PlannedAttempt[] = [];
  if (route && route.provider !== 'auto' && providerAvailable(cfg, route.provider)) {
    plan.push(route.model ? { provider: route.provider, model: route.model } : { provider: route.provider });
  }
  for (const p of DEFAULT_ORDER) {
    if (!providerAvailable(cfg, p)) continue;
    if (plan.some((a) => a.provider === p && !a.model)) continue;
    plan.push({ provider: p });
  }
  return plan;
}

export interface AttemptLog {
  provider: AiProvider;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  success: boolean;
  errorCode: string | null;
  qualityFlag: 'BN_OK' | 'BN_LOW' | null;
}

export interface RoutedResult extends CompletionResult {
  attempts: AttemptLog[];
  /** Only set when the output language is Bangla. */
  qualityFlag: 'BN_OK' | 'BN_RETRIED' | 'BN_LOW' | null;
}

function noteProviderFailure(provider: AiProvider, error: AiProviderError) {
  if (provider === 'anthropic' && error.code === 'AUTH') {
    anthropicUnavailableUntil = Date.now() + ANTHROPIC_COOLDOWN_MS;
    logger.warn('AI: Anthropic rejected the configured API key — using the next provider for 10 minutes');
  } else {
    logger.warn(`AI: ${provider} call failed — trying the next provider`, { code: error.code, reason: error.message });
  }
}

/**
 * One generation along the planned attempts. With `language: 'bn'` the text
 * is checked (checkBangla); a failing answer is retried once with the next
 * provider/model, and the better of the two is returned with a quality flag.
 * Throws AiProviderError when nothing usable came back. `attempts` lists
 * every provider call made, for usage logging.
 */
export async function completeRouted(
  opts: CompletionRequest & { language?: 'en' | 'bn'; postProcess?: (text: string) => string },
  route?: AiRoute | null,
): Promise<RoutedResult> {
  const cfg = getAiConfig();
  if (!cfg.configured) throw new AiProviderError('AI is not configured', 'NOT_CONFIGURED');
  const attempts: AttemptLog[] = [];
  const errors: AiProviderError[] = [];
  let best: { r: CompletionResult; text: string; check: BanglaCheck } | null = null;
  let qualityRetryUsed = false;

  for (const a of planAttempts(cfg, route)) {
    const started = Date.now();
    try {
      const r = await aiProviders[a.provider](cfg, opts, a.model);
      const text = opts.postProcess ? opts.postProcess(r.text) : r.text;
      if (!text) throw new AiProviderError('The AI model returned unusable text', 'EMPTY');
      const log: AttemptLog = {
        provider: r.provider,
        model: r.model,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        latencyMs: Date.now() - started,
        success: true,
        errorCode: null,
        qualityFlag: null,
      };
      attempts.push(log);
      if (opts.language !== 'bn') return { ...r, text, attempts, qualityFlag: null };

      const check = checkBangla(text);
      log.qualityFlag = check.ok ? 'BN_OK' : 'BN_LOW';
      if (check.ok) return { ...r, text, attempts, qualityFlag: qualityRetryUsed ? 'BN_RETRIED' : 'BN_OK' };
      logger.warn('AI: Bangla check failed', { model: r.model, issue: check.issue, banglaShare: check.banglaShare });
      if (!best || betterBangla(best.check, check) === 'b') best = { r, text, check };
      if (qualityRetryUsed) break;
      qualityRetryUsed = true;
    } catch (error) {
      if (!(error instanceof AiProviderError)) throw error;
      attempts.push({
        provider: a.provider,
        model: a.model ? `${a.provider}:${a.model}` : null,
        inputTokens: null,
        outputTokens: null,
        latencyMs: Date.now() - started,
        success: false,
        errorCode: error.code,
        qualityFlag: null,
      });
      errors.push(error);
      noteProviderFailure(a.provider, error);
    }
  }

  if (best) return { ...best.r, text: best.text, attempts, qualityFlag: 'BN_LOW' };
  const last = errors[errors.length - 1] ?? new AiProviderError('No AI provider available', 'NOT_CONFIGURED');
  throw Object.assign(last, { attempts });
}

/**
 * One generation, trying Anthropic, then OpenRouter, then Gemini. Throws
 * AiProviderError when no provider is configured or every configured provider failed.
 */
export async function complete(opts: CompletionRequest): Promise<CompletionResult> {
  const { attempts: _a, qualityFlag: _q, ...r } = await completeRouted(opts);
  return r;
}

// ── Logging ─────────────────────────────────────────────────────────────────

export interface AiCallContext {
  institutionId: string;
  /** Null for unauthenticated callers (public admission assistant). */
  userId: string | null;
}

export interface AiLogEntry {
  feature: string;
  prompt?: string | null;
  response?: string | null;
  model?: string | null;
  inputTokens?: number | null;
  outputTokens?: number | null;
  isDemo: boolean;
  status: 'SUCCESS' | 'FALLBACK' | 'FAILED';
}

const MAX_LOG_CHARS = 20_000;
const clip = (s: string | null | undefined) => (s == null ? null : s.length > MAX_LOG_CHARS ? `${s.slice(0, MAX_LOG_CHARS)}…` : s);

/** Writes AiInteraction (when there's a user) + UsageRecord. Returns the interaction id, or null. Never throws. */
export async function logAiCall(ctx: AiCallContext, entry: AiLogEntry): Promise<string | null> {
  let interactionId: string | null = null;
  try {
    if (ctx.userId) {
      const row = await prisma.aiInteraction.create({
        data: {
          institutionId: ctx.institutionId,
          userId: ctx.userId,
          feature: entry.feature,
          prompt: clip(entry.prompt),
          response: clip(entry.response),
          model: entry.model ?? null,
          inputTokens: entry.inputTokens ?? null,
          outputTokens: entry.outputTokens ?? null,
          isDemo: entry.isDemo,
          status: entry.status,
        },
        select: { id: true },
      });
      interactionId = row.id;
    }
  } catch (error) {
    logger.warn('AI: could not write AiInteraction (migration applied?)', { error: (error as Error).message, feature: entry.feature });
  }
  try {
    await prisma.usageRecord.create({
      data: {
        institutionId: ctx.institutionId,
        metric: UsageMetric.AI_CALL,
        quantity: 1,
        meta: {
          feature: entry.feature,
          isDemo: entry.isDemo,
          model: entry.model ?? null,
          inputTokens: entry.inputTokens ?? null,
          outputTokens: entry.outputTokens ?? null,
          status: entry.status,
        },
      },
    });
  } catch (error) {
    logger.warn('AI: could not write UsageRecord (migration applied?)', { error: (error as Error).message, feature: entry.feature });
  }
  return interactionId;
}

// ── The one entry point features use ────────────────────────────────────────

export interface AiRunResult {
  text: string;
  demo: boolean;
  /** Provider that produced the text, or null for template (demo) output. */
  provider: AiProvider | null;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  /** Set when a key is configured but the real call failed and the template was used. */
  aiError?: string;
  interactionId: string | null;
  /** Track H: Bangla output check (BN_OK | BN_RETRIED | BN_LOW), only for Bangla output. */
  qualityFlag?: 'BN_OK' | 'BN_RETRIED' | 'BN_LOW' | null;
}

/**
 * Real model call when configured, otherwise (or on failure) the caller's
 * deterministic `demoText`. `postProcess` can tidy/validate model output
 * (e.g. trim to one paragraph); returning '' moves on to the next provider
 * and finally the template.
 *
 * Track H: the task's AI settings pick the provider/model (or switch the task
 * off, which returns the template); the monthly cap is checked first and
 * throws AiLimitError (429) with a friendly message; every provider attempt
 * is written to AiUsageLog with tokens, latency and an estimated cost.
 */
export async function runAi(
  ctx: AiCallContext,
  opts: {
    feature: string;
    system: string;
    prompt: string;
    demoText: string;
    maxTokens?: number;
    advanced?: boolean;
    postProcess?: (text: string) => string;
    /** Skip logging (caller logs itself, e.g. to attach the id to a draft). */
    skipLog?: boolean;
    /** Defaults to the feature's task (taskForFeature). */
    task?: AiTask;
    /** 'bn' turns on the Bangla quality check and one retry. */
    language?: 'en' | 'bn';
  },
): Promise<AiRunResult> {
  const cfg = getAiConfig();
  const task = opts.task ?? taskForFeature(opts.feature);
  const usageBase = { institutionId: ctx.institutionId, userId: ctx.userId, task, feature: opts.feature };
  const template = (aiError?: string): AiRunResult => ({
    text: opts.demoText,
    demo: true,
    provider: null,
    model: null,
    inputTokens: null,
    outputTokens: null,
    ...(aiError ? { aiError } : {}),
    interactionId: null,
  });

  if (!cfg.configured) {
    const result = template();
    if (!opts.skipLog) {
      result.interactionId = await logAiCall(ctx, { feature: opts.feature, prompt: opts.prompt, response: opts.demoText, isDemo: true, status: 'SUCCESS' });
    }
    await recordAiUsage([{ ...usageBase, provider: 'template', model: null, inputTokens: null, outputTokens: null, latencyMs: 0, success: true, errorCode: 'NOT_CONFIGURED', qualityFlag: null }]);
    return result;
  }

  const settings = await getEffectiveAiSettings(ctx.institutionId);
  const taskSetting = settings.tasks[task];
  if (!taskSetting.enabled) {
    const result = template('AI is turned off for this task in AI settings. Showing template output generated from your data instead.');
    await recordAiUsage([{ ...usageBase, provider: 'template', model: null, inputTokens: null, outputTokens: null, latencyMs: 0, success: true, errorCode: 'TASK_OFF', qualityFlag: null }]);
    return result;
  }
  await assertWithinAiCap(ctx.institutionId, settings);

  try {
    const r = await completeRouted(
      { system: opts.system, prompt: opts.prompt, maxTokens: opts.maxTokens, advanced: opts.advanced, language: opts.language, postProcess: opts.postProcess },
      { provider: taskSetting.provider, model: taskSetting.model },
    );
    await recordAiUsage(r.attempts.map((a) => ({ ...usageBase, ...a, qualityFlag: a.qualityFlag === 'BN_LOW' ? 'BN_LOW' : a.success && r.qualityFlag ? r.qualityFlag : a.qualityFlag })));
    const result: AiRunResult = {
      text: r.text,
      demo: false,
      provider: r.provider,
      model: r.model,
      inputTokens: r.inputTokens,
      outputTokens: r.outputTokens,
      interactionId: null,
      ...(opts.language === 'bn' ? { qualityFlag: r.qualityFlag } : {}),
    };
    if (!opts.skipLog) {
      result.interactionId = await logAiCall(ctx, {
        feature: opts.feature,
        prompt: opts.prompt,
        response: r.text,
        model: r.model,
        inputTokens: r.inputTokens,
        outputTokens: r.outputTokens,
        isDemo: false,
        status: 'SUCCESS',
      });
    }
    return result;
  } catch (error) {
    const attempts = (error as { attempts?: AttemptLog[] }).attempts ?? [];
    await recordAiUsage([
      ...attempts.map((a) => ({ ...usageBase, ...a })),
      { ...usageBase, provider: 'template', model: null, inputTokens: null, outputTokens: null, latencyMs: 0, success: true, errorCode: 'FALLBACK', qualityFlag: null },
    ]);
    const message = error instanceof AiProviderError ? error.message : 'Unexpected AI error';
    logger.warn('AI: provider call failed — using template output', { feature: opts.feature, error: (error as Error).message });
    const result = template(`${message}. Showing template output generated from your data instead.`);
    if (!opts.skipLog) {
      result.interactionId = await logAiCall(ctx, {
        feature: opts.feature,
        prompt: opts.prompt,
        response: opts.demoText,
        model: 'template',
        isDemo: true,
        status: 'FALLBACK',
      });
    }
    return result;
  }
}

/** Shared tail for every system prompt: plain text, no invented facts. */
export const GROUNDING_RULES =
  'Use only the facts provided in the user message. Never invent numbers, names, dates or policies. ' +
  'Write plain text without Markdown headings or tables. Be concise. ' +
  'House style: plain, specific, active sentences; lead with the point; no hype or filler; no em dashes. ' +
  'Never use these words: delve, foster, leverage, utilize, facilitate, empower, streamline, robust, seamless, cutting-edge, world-class, holistic, transformative, elevate, unlock. ' +
  'When asked for Bangla, write natural Bangla.';
