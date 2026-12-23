// =============================================================================
// Track H: AI settings per task (school + platform default), monthly caps and
// the usage/cost log. Every school query is scoped by institutionId; the
// platform row (scopeKey 'PLATFORM') and platform-wide usage are SUPER_ADMIN
// only (enforced in ai.routes.ts).
//
// No API keys are stored here: provider keys stay in the server environment.
// =============================================================================

import { Prisma } from '@prisma/client';
import { prisma } from '../../config/prisma';
import { AppError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import {
  AI_TASKS,
  capMessage,
  checkCap,
  dhakaMonthWindow,
  estimateCostUsd,
  parseFeeRecoverySettings,
  parseTasks,
  resolveEffective,
  type FeeRecoverySettings,
  type AiSettingsRow,
  type AiTask,
  type AiTaskSettings,
  type EffectiveAiSettings,
  type MonthUsage,
} from './ai.settings.logic';
import {
  DEFAULT_GEMINI_MODEL,
  DEFAULT_MODEL,
  DEFAULT_ADVANCED_MODEL,
  getAiConfig,
} from './ai.client';

export const PLATFORM_SCOPE = 'PLATFORM';

/** 429 with a message a school admin can act on. */
export class AiLimitError extends AppError {
  public readonly code = 'AI_LIMIT_REACHED' as const;
  constructor(message: string) {
    super(message, 429);
  }
}

const ROW_SELECT = { tasks: true, monthlyRequestCap: true, monthlyTokenCap: true, updatedAt: true } as const;

// Short cache: runAi reads settings on every call (bulk comments run 150).
// Saving through this module clears it, so a change applies at once here.
const CACHE_MS = 30_000;
const cache = new Map<string, { at: number; value: EffectiveAiSettings }>();

export function clearAiSettingsCache() {
  cache.clear();
}

async function readRow(scopeKey: string): Promise<(AiSettingsRow & { updatedAt: Date }) | null> {
  try {
    return await prisma.aiSettings.findUnique({ where: { scopeKey }, select: ROW_SELECT });
  } catch (error) {
    // Table missing before the migration is applied: behave as "no settings".
    logger.warn('AI settings: could not read (migration applied?)', { error: (error as Error).message });
    return null;
  }
}

export async function getEffectiveAiSettings(institutionId: string): Promise<EffectiveAiSettings> {
  const hit = cache.get(institutionId);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;
  const [platform, school] = await Promise.all([readRow(PLATFORM_SCOPE), readRow(institutionId)]);
  const value = resolveEffective(platform, school);
  cache.set(institutionId, { at: Date.now(), value });
  return value;
}

// ── Caps ───────────────────────────────────────────────────────────────────────

/** Real provider calls and their tokens this Dhaka month (template output is free and not counted). */
export async function monthUsage(institutionId: string, now = new Date()): Promise<MonthUsage> {
  const { start, end } = dhakaMonthWindow(now);
  const agg = await prisma.aiUsageLog.aggregate({
    where: { institutionId, createdAt: { gte: start, lt: end }, provider: { not: 'template' } },
    _count: { _all: true },
    _sum: { inputTokens: true, outputTokens: true },
  });
  return { requests: agg._count._all, tokens: (agg._sum.inputTokens ?? 0) + (agg._sum.outputTokens ?? 0) };
}

export async function assertWithinAiCap(institutionId: string, settings: EffectiveAiSettings): Promise<void> {
  if (settings.monthlyRequestCap == null && settings.monthlyTokenCap == null) return;
  let used: MonthUsage;
  try {
    used = await monthUsage(institutionId);
  } catch (error) {
    logger.warn('AI cap: usage lookup failed, allowing the call', { error: (error as Error).message });
    return;
  }
  const c = checkCap(settings, used);
  if (!c.ok) throw new AiLimitError(capMessage(c, dhakaMonthWindow().end));
}

// ── Usage log ─────────────────────────────────────────────────────────────────

export interface UsageEntry {
  institutionId: string;
  userId: string | null;
  task: AiTask;
  feature: string;
  provider: string;
  model: string | null;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  success: boolean;
  errorCode: string | null;
  qualityFlag: string | null;
}

/** Never throws: usage logging must not break an AI screen. */
export async function recordAiUsage(entries: UsageEntry[]): Promise<void> {
  if (!entries.length) return;
  try {
    await prisma.aiUsageLog.createMany({
      data: entries.map((e) => ({
        institutionId: e.institutionId,
        userId: e.userId,
        task: e.task,
        feature: e.feature.slice(0, 60),
        provider: e.provider,
        model: e.model?.slice(0, 160) ?? null,
        inputTokens: e.inputTokens,
        outputTokens: e.outputTokens,
        latencyMs: Math.max(0, Math.round(e.latencyMs)),
        success: e.success,
        errorCode: e.errorCode,
        estimatedCostUsd: new Prisma.Decimal(e.success ? estimateCostUsd(e.provider, e.model, e.inputTokens, e.outputTokens) : 0),
        qualityFlag: e.qualityFlag,
      })),
    });
  } catch (error) {
    logger.warn('AI: could not write AiUsageLog (migration applied?)', { error: (error as Error).message });
  }
}

// ── Settings read / write ──────────────────────────────────────────────────────

/** What the settings page needs: env-level provider status (never keys) and default models. */
export function providerStatus() {
  const cfg = getAiConfig();
  return {
    anthropic: { configured: cfg.anthropicConfigured, defaultModel: cfg.model || DEFAULT_MODEL, advancedModel: cfg.advancedModel || DEFAULT_ADVANCED_MODEL },
    openrouter: { configured: cfg.openrouterConfigured, defaultModel: cfg.openrouterModels[0], models: cfg.openrouterModels },
    gemini: { configured: cfg.geminiConfigured, defaultModel: cfg.geminiModel || DEFAULT_GEMINI_MODEL },
  };
}

function fullTasks(raw: unknown): Partial<AiTaskSettings> {
  return parseTasks(raw);
}

export async function getSchoolSettings(institutionId: string) {
  const [platform, school] = await Promise.all([readRow(PLATFORM_SCOPE), readRow(institutionId)]);
  const effective = resolveEffective(platform, school);
  return {
    scope: 'SCHOOL' as const,
    tasks: AI_TASKS,
    school: {
      tasks: fullTasks(school?.tasks),
      monthlyRequestCap: school?.monthlyRequestCap ?? null,
      monthlyTokenCap: school?.monthlyTokenCap ?? null,
      updatedAt: school?.updatedAt ?? null,
    },
    platform: {
      tasks: fullTasks(platform?.tasks),
      monthlyRequestCap: platform?.monthlyRequestCap ?? null,
      monthlyTokenCap: platform?.monthlyTokenCap ?? null,
    },
    effective,
    usage: await monthUsage(institutionId).catch(() => ({ requests: 0, tokens: 0 })),
    providers: providerStatus(),
  };
}

export async function getPlatformSettings() {
  const platform = await readRow(PLATFORM_SCOPE);
  return {
    scope: 'PLATFORM' as const,
    tasks: AI_TASKS,
    platform: {
      tasks: fullTasks(platform?.tasks),
      monthlyRequestCap: platform?.monthlyRequestCap ?? null,
      monthlyTokenCap: platform?.monthlyTokenCap ?? null,
      updatedAt: platform?.updatedAt ?? null,
    },
    effective: resolveEffective(platform, null),
    providers: providerStatus(),
  };
}

export interface SaveSettingsInput {
  tasks: Partial<Record<AiTask, { enabled: boolean; provider: string; model?: string | null }>>;
  monthlyRequestCap: number | null;
  monthlyTokenCap: number | null;
}

async function saveRow(scopeKey: string, institutionId: string | null, input: SaveSettingsInput, userId: string) {
  // Re-parse so only valid tasks/providers/models are ever stored.
  const tasks = parseTasks(input.tasks) as Prisma.InputJsonValue;
  const data = { tasks, monthlyRequestCap: input.monthlyRequestCap, monthlyTokenCap: input.monthlyTokenCap, updatedById: userId };
  await prisma.aiSettings.upsert({
    where: { scopeKey },
    create: { scopeKey, institutionId, ...data },
    update: data,
  });
  clearAiSettingsCache();
  logger.info('AI settings saved', { scope: institutionId ? 'school' : 'platform', institutionId });
}

export async function saveSchoolSettings(institutionId: string, input: SaveSettingsInput, userId: string) {
  await saveRow(institutionId, institutionId, input, userId);
  return getSchoolSettings(institutionId);
}

export async function savePlatformSettings(input: SaveSettingsInput, userId: string) {
  await saveRow(PLATFORM_SCOPE, null, input, userId);
  return getPlatformSettings();
}

// ── AI fee recovery settings (AiSettings.feeRecovery) ─────────────────────────

/** The school's fee recovery settings (defaults when none are saved). Never throws. */
export async function getFeeRecoverySettings(institutionId: string): Promise<FeeRecoverySettings> {
  try {
    const row = await prisma.aiSettings.findUnique({ where: { scopeKey: institutionId }, select: { feeRecovery: true } });
    return parseFeeRecoverySettings(row?.feeRecovery);
  } catch (error) {
    logger.warn('AI fee recovery: could not read settings, using defaults', { error: (error as Error).message });
    return parseFeeRecoverySettings(null);
  }
}

export async function saveFeeRecoverySettings(institutionId: string, input: Partial<FeeRecoverySettings>, userId: string): Promise<FeeRecoverySettings> {
  const current = await getFeeRecoverySettings(institutionId);
  const next = parseFeeRecoverySettings({ ...current, ...input });
  const feeRecovery = next as unknown as Prisma.InputJsonValue;
  await prisma.aiSettings.upsert({
    where: { scopeKey: institutionId },
    create: { scopeKey: institutionId, institutionId, feeRecovery, updatedById: userId },
    update: { feeRecovery, updatedById: userId },
  });
  logger.info('AI fee recovery settings saved', { institutionId });
  return next;
}

// ── Usage report ───────────────────────────────────────────────────────────────

interface GroupRow {
  requests: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  avgLatencyMs: number;
}

const n = (v: unknown) => Number(v ?? 0);

/**
 * Totals by task, by model and by month for the last `months` Dhaka months.
 * institutionId = null means platform-wide (SUPER_ADMIN only), with a per-school list.
 */
export async function usageReport(institutionId: string | null, months: number) {
  const now = new Date();
  const { start: thisMonthStart } = dhakaMonthWindow(now);
  const local = new Date(thisMonthStart.getTime() + 6 * 3600_000);
  const since = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - (months - 1), 1) - 6 * 3600_000);
  const scope = institutionId ? Prisma.sql`AND "institutionId" = ${institutionId}` : Prisma.empty;

  const agg = (groupExpr: Prisma.Sql) => prisma.$queryRaw<(Record<string, unknown> & { key: string | null })[]>`
    SELECT ${groupExpr} AS key,
           COUNT(*) FILTER (WHERE provider <> 'template')::int AS requests,
           COUNT(*) FILTER (WHERE NOT success)::int AS failed,
           COALESCE(SUM("inputTokens"), 0)::bigint AS "inputTokens",
           COALESCE(SUM("outputTokens"), 0)::bigint AS "outputTokens",
           COALESCE(SUM("estimatedCostUsd"), 0)::float AS "costUsd",
           COALESCE(AVG("latencyMs") FILTER (WHERE provider <> 'template'), 0)::float AS "avgLatencyMs",
           COUNT(*) FILTER (WHERE provider = 'template')::int AS "templateCount",
           COUNT(*) FILTER (WHERE "qualityFlag" = 'BN_LOW')::int AS "bnLow",
           COUNT(*) FILTER (WHERE "qualityFlag" = 'BN_RETRIED')::int AS "bnRetried"
      FROM "AiUsageLog"
     WHERE "createdAt" >= ${since} ${scope}
     GROUP BY 1
     ORDER BY 1`;

  const shape = (rows: (Record<string, unknown> & { key: string | null })[]) =>
    rows.map((r) => ({
      key: r.key ?? 'unknown',
      requests: n(r.requests),
      failed: n(r.failed),
      inputTokens: n(r.inputTokens),
      outputTokens: n(r.outputTokens),
      costUsd: Math.round(n(r.costUsd) * 10000) / 10000,
      avgLatencyMs: Math.round(n(r.avgLatencyMs)),
      templateCount: n(r.templateCount),
      bnLow: n(r.bnLow),
      bnRetried: n(r.bnRetried),
    }));

  const [byTask, byModel, byMonth] = await Promise.all([
    agg(Prisma.sql`task`),
    agg(Prisma.sql`COALESCE(model, provider)`),
    agg(Prisma.sql`to_char("createdAt" + interval '6 hours', 'YYYY-MM')`),
  ]);

  let bySchool: { institutionId: string; name: string; requests: number; tokens: number; costUsd: number }[] = [];
  if (!institutionId) {
    const rows = shape(await agg(Prisma.sql`"institutionId"`));
    const names = await prisma.institution.findMany({ where: { id: { in: rows.map((r) => r.key) } }, select: { id: true, name: true } });
    const nameOf = new Map(names.map((x) => [x.id, x.name]));
    bySchool = rows
      .map((r) => ({ institutionId: r.key, name: nameOf.get(r.key) ?? r.key, requests: r.requests, tokens: r.inputTokens + r.outputTokens, costUsd: r.costUsd }))
      .sort((a, b) => b.costUsd - a.costUsd || b.requests - a.requests)
      .slice(0, 50);
  }

  const byMonthRows = shape(byMonth);
  const totals = byMonthRows.reduce<GroupRow & { templateCount: number }>(
    (t, r) => ({
      requests: t.requests + r.requests,
      failed: t.failed + r.failed,
      inputTokens: t.inputTokens + r.inputTokens,
      outputTokens: t.outputTokens + r.outputTokens,
      costUsd: Math.round((t.costUsd + r.costUsd) * 10000) / 10000,
      avgLatencyMs: 0,
      templateCount: t.templateCount + r.templateCount,
    }),
    { requests: 0, failed: 0, inputTokens: 0, outputTokens: 0, costUsd: 0, avgLatencyMs: 0, templateCount: 0 },
  );

  const current = institutionId ? await monthUsage(institutionId, now) : null;
  const effective = institutionId ? await getEffectiveAiSettings(institutionId) : null;

  return {
    scope: institutionId ? ('SCHOOL' as const) : ('PLATFORM' as const),
    months,
    since,
    totals,
    byTask: shape(byTask),
    byModel: shape(byModel),
    byMonth: byMonthRows,
    bySchool,
    thisMonth: current
      ? { ...current, monthlyRequestCap: effective?.monthlyRequestCap ?? null, monthlyTokenCap: effective?.monthlyTokenCap ?? null, period: dhakaMonthWindow(now).period }
      : null,
  };
}
