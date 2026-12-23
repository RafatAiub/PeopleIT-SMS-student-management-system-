// =============================================================================
// Track H: AI settings per task, cost estimates and monthly caps. Pure (no DB,
// no network): unit-tested in tests/ai-config-logic.test.ts.
//
// Precedence for a school's effective settings:
//   task provider/model/on-off: school row → platform row → built-in default
//   monthly caps: the lower of the school's and the platform's (the platform
//   cap is a ceiling a school can only tighten).
// =============================================================================

export const AI_TASKS = ['LESSON_PLAN', 'QUESTION_PAPER', 'REPORT_COMMENT', 'TRANSLATION', 'CHAT', 'GENERAL'] as const;
export type AiTask = (typeof AI_TASKS)[number];

export const AI_PROVIDER_CHOICES = ['auto', 'anthropic', 'openrouter', 'gemini'] as const;
export type AiProviderChoice = (typeof AI_PROVIDER_CHOICES)[number];

export interface AiTaskSetting {
  enabled: boolean;
  provider: AiProviderChoice;
  /** Model id for that provider (e.g. "claude-haiku-4-5", "google/gemma-4-31b-it:free"); null = provider default. */
  model: string | null;
}

export type AiTaskSettings = Record<AiTask, AiTaskSetting>;

export interface AiSettingsRow {
  tasks: unknown;
  monthlyRequestCap: number | null;
  monthlyTokenCap: number | null;
}

export interface EffectiveAiSettings {
  tasks: AiTaskSettings;
  monthlyRequestCap: number | null;
  monthlyTokenCap: number | null;
}

export const DEFAULT_TASK_SETTING: AiTaskSetting = { enabled: true, provider: 'auto', model: null };

/** Model ids are provider slugs: letters, digits and . _ : / - only. */
export const MODEL_ID_RE = /^[A-Za-z0-9._:/-]{1,120}$/;

/** Which task a feature (AiInteraction.feature) belongs to. Anything unlisted is GENERAL. */
const FEATURE_TASK: Record<string, AiTask> = {
  lesson_plan: 'LESSON_PLAN',
  question_paper: 'QUESTION_PAPER',
  report_comment: 'REPORT_COMMENT',
  translation: 'TRANSLATION',
  knowledge_ask: 'CHAT',
  guardian_chat: 'CHAT',
  admission_assistant: 'CHAT',
};

export function taskForFeature(feature: string): AiTask {
  return FEATURE_TASK[feature] ?? 'GENERAL';
}

function isTask(k: string): k is AiTask {
  return (AI_TASKS as readonly string[]).includes(k);
}

/** Reads a stored `tasks` JSON leniently: unknown keys and bad values are dropped. */
export function parseTasks(raw: unknown): Partial<AiTaskSettings> {
  const out: Partial<AiTaskSettings> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!isTask(k) || !v || typeof v !== 'object') continue;
    const r = v as Record<string, unknown>;
    const provider = (AI_PROVIDER_CHOICES as readonly string[]).includes(String(r.provider)) ? (r.provider as AiProviderChoice) : 'auto';
    const model = typeof r.model === 'string' && MODEL_ID_RE.test(r.model.trim()) ? r.model.trim() : null;
    out[k] = { enabled: r.enabled !== false, provider, model: provider === 'auto' ? null : model };
  }
  return out;
}

const minCap = (a: number | null | undefined, b: number | null | undefined): number | null => {
  const vals = [a, b].filter((x): x is number => typeof x === 'number' && x >= 0);
  return vals.length ? Math.min(...vals) : null;
};

export function resolveEffective(platform: AiSettingsRow | null, school: AiSettingsRow | null): EffectiveAiSettings {
  const p = parseTasks(platform?.tasks);
  const s = parseTasks(school?.tasks);
  const tasks = {} as AiTaskSettings;
  for (const t of AI_TASKS) tasks[t] = s[t] ?? p[t] ?? { ...DEFAULT_TASK_SETTING };
  return {
    tasks,
    monthlyRequestCap: minCap(platform?.monthlyRequestCap, school?.monthlyRequestCap),
    monthlyTokenCap: minCap(platform?.monthlyTokenCap, school?.monthlyTokenCap),
  };
}

// ── AI fee recovery (feature `fee_recovery`, task GENERAL) ─────────────────────
// Stored per school in AiSettings.feeRecovery. `minDaysBetween` is the ONE
// shared reminder gap: AI recovery and coaching auto-reminders both honour it.

export const FEE_RECOVERY_LANGUAGES = ['en', 'bn'] as const;
export const FEE_RECOVERY_TONES = ['formal', 'friendly', 'urgent'] as const;

export interface FeeRecoverySettings {
  /** Daily ~09:00 Dhaka draft preparation (never sends). */
  autoPrepare: boolean;
  /** Days between two fee SMS to the same family (0 = no gap). */
  minDaysBetween: number;
  /** Families owing less than this (taka) are skipped. */
  minAmount: number;
  language: (typeof FEE_RECOVERY_LANGUAGES)[number];
  tone: (typeof FEE_RECOVERY_TONES)[number];
}

export const FEE_RECOVERY_DEFAULTS: FeeRecoverySettings = {
  autoPrepare: false,
  minDaysBetween: 7,
  minAmount: 1,
  language: 'bn',
  tone: 'formal',
};

/** Reads stored settings leniently: bad values fall back to the defaults. */
export function parseFeeRecoverySettings(raw: unknown): FeeRecoverySettings {
  const d = FEE_RECOVERY_DEFAULTS;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...d };
  const r = raw as Record<string, unknown>;
  const int = (v: unknown, min: number, max: number, def: number) =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : def;
  const num = (v: unknown, min: number, max: number, def: number) => (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : def);
  return {
    autoPrepare: typeof r.autoPrepare === 'boolean' ? r.autoPrepare : d.autoPrepare,
    minDaysBetween: int(r.minDaysBetween, 0, 90, d.minDaysBetween),
    minAmount: num(r.minAmount, 0, 1_000_000, d.minAmount),
    language: (FEE_RECOVERY_LANGUAGES as readonly string[]).includes(String(r.language)) ? (r.language as FeeRecoverySettings['language']) : d.language,
    tone: (FEE_RECOVERY_TONES as readonly string[]).includes(String(r.tone)) ? (r.tone as FeeRecoverySettings['tone']) : d.tone,
  };
}

// ── Monthly window (Asia/Dhaka, UTC+6, no DST) ─────────────────────────────────

const DHAKA_OFFSET_MS = 6 * 3600_000;

/** [start, end) of the Dhaka calendar month containing `now`, as UTC instants. */
export function dhakaMonthWindow(now = new Date()): { start: Date; end: Date; period: string } {
  const local = new Date(now.getTime() + DHAKA_OFFSET_MS);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const start = new Date(Date.UTC(y, m, 1) - DHAKA_OFFSET_MS);
  const end = new Date(Date.UTC(y, m + 1, 1) - DHAKA_OFFSET_MS);
  return { start, end, period: `${y}-${String(m + 1).padStart(2, '0')}` };
}

// ── Caps ───────────────────────────────────────────────────────────────────────

export interface MonthUsage {
  requests: number;
  tokens: number;
}

export type CapCheck = { ok: true } | { ok: false; kind: 'requests' | 'tokens'; used: number; cap: number };

export function checkCap(settings: Pick<EffectiveAiSettings, 'monthlyRequestCap' | 'monthlyTokenCap'>, used: MonthUsage): CapCheck {
  if (settings.monthlyRequestCap != null && used.requests >= settings.monthlyRequestCap) {
    return { ok: false, kind: 'requests', used: used.requests, cap: settings.monthlyRequestCap };
  }
  if (settings.monthlyTokenCap != null && used.tokens >= settings.monthlyTokenCap) {
    return { ok: false, kind: 'tokens', used: used.tokens, cap: settings.monthlyTokenCap };
  }
  return { ok: true };
}

export function capMessage(c: Extract<CapCheck, { ok: false }>, resetsOn: Date): string {
  const when = resetsOn.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'Asia/Dhaka' });
  const what = c.kind === 'requests' ? `${c.cap.toLocaleString('en-US')} AI requests` : `${c.cap.toLocaleString('en-US')} AI tokens`;
  return `Your school has used this month's AI allowance (${what}). It resets on ${when}. An admin can change the limit in AI settings.`;
}

// ── Cost estimate (USD per 1M tokens) ──────────────────────────────────────────
// Anthropic prices are the published first-party API rates (checked 2026-12);
// Gemini is an estimate. Free OpenRouter models (":free") cost 0. Unknown paid
// models fall back to the provider's default row so a cost is never hidden.

interface Price {
  input: number;
  output: number;
}

const PRICES: { match: RegExp; price: Price }[] = [
  { match: /:free$/, price: { input: 0, output: 0 } },
  { match: /claude-haiku-5-5/, price: { input: 0.1, output: 0.5 } },
  { match: /claude-haiku-4-5/, price: { input: 1, output: 5 } },
  { match: /claude-sonnet-5(-5)?\b/, price: { input: 2, output: 10 } },
  { match: /claude-sonnet-4-6/, price: { input: 3, output: 15 } },
  { match: /claude-opus-5-5/, price: { input: 4, output: 20 } },
  { match: /claude-opus/, price: { input: 5, output: 25 } },
  { match: /gemini.*flash-lite/, price: { input: 0.1, output: 0.4 } },
  { match: /gemini.*flash/, price: { input: 0.3, output: 2.5 } },
];

const PROVIDER_FALLBACK: Record<string, Price> = {
  anthropic: { input: 1, output: 5 },
  gemini: { input: 0.3, output: 2.5 },
  openrouter: { input: 0, output: 0 },
};

export function priceFor(provider: string, model: string | null | undefined): Price {
  const m = (model ?? '').toLowerCase();
  for (const p of PRICES) if (p.match.test(m)) return p.price;
  return PROVIDER_FALLBACK[provider] ?? { input: 0, output: 0 };
}

export function estimateCostUsd(provider: string, model: string | null | undefined, inputTokens: number | null | undefined, outputTokens: number | null | undefined): number {
  if (provider === 'template') return 0;
  const p = priceFor(provider, model);
  const cost = ((inputTokens ?? 0) * p.input + (outputTokens ?? 0) * p.output) / 1_000_000;
  return Math.round(cost * 1_000_000) / 1_000_000;
}
