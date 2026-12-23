// =============================================================================
// AI fee recovery — prepare one SMS draft per family that owes overdue fees,
// staff review it, and approval sends it at once through the fee-dues SMS
// sender (school SMS credits + reminder log + shared lastRemindedAt gap).
//
// Money / credits safety:
//   - Nothing is sent without a person approving (the scheduler only prepares).
//   - Each draft is CLAIMED with a conditional update before its SMS goes out
//     (DRAFT → APPROVED, or a failed APPROVED draft's error → null for a
//     retry). Two staff clicking "Approve all" together send each SMS once.
//   - A send that did not go out keeps the draft APPROVED with `sendError`,
//     so it can be retried; a sent one becomes PUBLISHED.
//
// AI cost: one runAi call per prepare writes a TEMPLATE with placeholders;
// names and amounts are filled in by code (feeRecovery.logic). Off, over the
// monthly limit or unusable output → the built-in template.
// =============================================================================

import { AiDraftStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { prisma } from '../../config/prisma';
import { ConflictError, NotFoundError } from '../../utils/AppError';
import { logger } from '../../utils/logger';
import { withAdvisoryLock } from '../../utils/advisoryLock';
import { maskPhone } from '../../utils/sms.service';
import { listDefaulters, type DefaulterRow } from '../fee-dues/dues.service';
import { isFeatureEnabled } from '../saas/entitlements.service';
import { lastRemindedMap, sendOneReminder } from '../fee-dues/reminders.service';
import { runAi, GROUNDING_RULES, type AiCallContext } from './ai.client';
import { smsInfo } from './ai.logic';
import { AiLimitError, getFeeRecoverySettings } from './ai.settings.service';
import * as repo from './ai.repository';
import {
  builtinTemplate,
  groupFamilies,
  joinNames,
  renderRecovery,
  skipReason,
  usableAiTemplate,
  type FamilyDue,
  type FamilyStudent,
  type SkipReason,
} from './feeRecovery.logic';

export const FEATURE = 'fee_recovery';
const ENTITY = 'Family';
/** Students read per prepare (dues query pages of 500). */
const MAX_STUDENTS = 5000;
/** Drafts created per prepare. */
const MAX_DRAFTS = 500;
const OPEN = [AiDraftStatus.DRAFT, AiDraftStatus.APPROVED];

export interface Requester {
  sub: string;
  role: string;
}

/** What a draft remembers about its family (AiDraft.meta). */
export interface FamilyMeta {
  key: string;
  phone: string | null;
  guardianName: string | null;
  students: FamilyStudent[];
  amount: number;
  oldestOverdueDays: number;
  lastRemindedAt: string | null;
}

function metaOf(raw: Prisma.JsonValue | null): FamilyMeta | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const m = raw as unknown as FamilyMeta;
  return Array.isArray(m.students) && typeof m.key === 'string' ? m : null;
}

// ── Families ──────────────────────────────────────────────────────────────────

async function defaulterRows(institutionId: string, studentIds?: string[]): Promise<DefaulterRow[]> {
  const rows: DefaulterRow[] = [];
  for (let page = 1; rows.length < MAX_STUDENTS; page += 1) {
    const res = await listDefaulters(institutionId, { page, pageSize: 500, ...(studentIds ? { studentIds, studentStatus: 'ALL' } : {}) });
    rows.push(...res.items);
    if (res.items.length < 500 || rows.length >= res.total) break;
  }
  return rows.slice(0, MAX_STUDENTS);
}

/** Every family owing overdue fees, with the shared "last reminded" date. */
export async function loadFamilies(institutionId: string, now = new Date()): Promise<FamilyDue[]> {
  const rows = await defaulterRows(institutionId);
  const last = await lastRemindedMap(institutionId, rows.map((r) => r.id));
  return groupFamilies(rows.map((r) => ({ ...r, lastRemindedAt: last.get(r.id) ?? null })), now);
}

// ── Prepare ───────────────────────────────────────────────────────────────────

const TEMPLATE_SYSTEM = (language: 'en' | 'bn', tone: string) =>
  `You write ONE short SMS fee reminder TEMPLATE that a school in Bangladesh sends to guardians whose fees are overdue. ` +
  `Write in ${language === 'bn' ? 'Bangla' : 'English'}, ${tone} tone, polite and respectful, at most ${language === 'bn' ? 70 : 160} characters ` +
  `including placeholders. Use these placeholders exactly as written: {students} (the children's first names), {amount} (the overdue amount ` +
  `in taka, digits only), {school} (the school name); optionally {days} (days overdue). Do not write any number, date, name or amount ` +
  `yourself. Output only the template text. ${GROUNDING_RULES}`;

async function smsTemplate(ctx: AiCallContext, language: 'en' | 'bn', tone: 'formal' | 'friendly' | 'urgent') {
  const fallback = builtinTemplate(language, tone);
  try {
    const ai = await runAi(ctx, {
      feature: FEATURE,
      system: TEMPLATE_SYSTEM(language, tone),
      prompt: `Placeholders: {students}, {amount}, {school}, {days}\nLanguage: ${language === 'bn' ? 'Bangla' : 'English'}\nTone: ${tone}`,
      demoText: fallback,
      language,
      maxTokens: 200,
    });
    const tpl = ai.demo ? fallback : usableAiTemplate(ai.text) ?? fallback;
    return { template: tpl, demo: ai.demo || tpl === fallback, aiError: ai.aiError };
  } catch (error) {
    if (error instanceof AiLimitError) return { template: fallback, demo: true, aiError: error.message };
    throw error;
  }
}

export interface PrepareResult {
  created: number;
  /** Families that already have an open draft (reused, not duplicated). */
  existing: number;
  skipped: Record<SkipReason, number>;
  overLimit: number;
  demo: boolean;
  aiError?: string;
}

export async function prepareRecovery(ctx: { institutionId: string; userId: string }, opts: { now?: Date } = {}): Promise<PrepareResult> {
  const out = await withAdvisoryLock(`fee-recovery-prepare:${ctx.institutionId}`, () => prepareLocked(ctx, opts.now ?? new Date()), { maxHoldMs: 10 * 60 * 1000 });
  if (!out.ran) throw new ConflictError('Reminders are already being prepared for this school. Please wait a moment.');
  return out.result;
}

async function prepareLocked(ctx: { institutionId: string; userId: string }, now: Date): Promise<PrepareResult> {
  const { institutionId } = ctx;
  const settings = await getFeeRecoverySettings(institutionId);
  const families = await loadFamilies(institutionId, now);

  const open = await prisma.aiDraft.findMany({
    where: { institutionId, feature: FEATURE, status: { in: OPEN } },
    select: { meta: true, entityId: true },
  });
  const openKeys = new Set(open.map((d) => metaOf(d.meta)?.key).filter((k): k is string => !!k));

  const result: PrepareResult = { created: 0, existing: 0, skipped: { NO_PHONE: 0, BELOW_MIN: 0, RECENTLY_REMINDED: 0 }, overLimit: 0, demo: true };
  const todo: FamilyDue[] = [];
  for (const f of families) {
    const why = skipReason(f, { minDaysBetween: settings.minDaysBetween, minAmount: settings.minAmount, now });
    if (why) result.skipped[why] += 1;
    else if (openKeys.has(f.key)) result.existing += 1;
    else todo.push(f);
  }
  const batch = todo.slice(0, MAX_DRAFTS);
  result.overLimit = todo.length - batch.length;
  if (!batch.length) return result;

  const tpl = await smsTemplate({ institutionId, userId: ctx.userId }, settings.language, settings.tone);
  result.demo = tpl.demo;
  if (tpl.aiError) result.aiError = tpl.aiError;
  const school = await repo.institutionName(institutionId);

  await prisma.aiDraft.createMany({
    data: batch.map((f) => {
      const meta: FamilyMeta = {
        key: f.key,
        phone: f.phone,
        guardianName: f.guardianName,
        students: f.students,
        amount: f.amount,
        oldestOverdueDays: f.oldestOverdueDays,
        lastRemindedAt: f.lastRemindedAt ? f.lastRemindedAt.toISOString() : null,
      };
      return {
        institutionId,
        feature: FEATURE,
        entityType: ENTITY,
        entityId: f.primaryStudentId,
        content: renderRecovery(tpl.template, {
          students: joinNames(f.students.map((s) => s.firstName), settings.language),
          amount: f.amount,
          days: f.oldestOverdueDays,
          school,
        }),
        meta: meta as unknown as Prisma.InputJsonValue,
        createdByUserId: ctx.userId,
      };
    }),
  });
  result.created = batch.length;
  logger.info('AI fee recovery prepared', { institutionId, created: result.created, existing: result.existing, skipped: result.skipped });
  return result;
}

// ── Review list ───────────────────────────────────────────────────────────────

type DraftRow = Awaited<ReturnType<typeof prisma.aiDraft.findMany>>[number];

function present(d: DraftRow) {
  const meta = metaOf(d.meta);
  return {
    id: d.id,
    entityId: d.entityId,
    status: d.status,
    content: d.content,
    sendError: d.sendError,
    createdAt: d.createdAt,
    reviewedAt: d.reviewedAt,
    sms: smsInfo(d.content),
    family: meta ? { ...meta, phone: meta.phone ? maskPhone(meta.phone) : null } : null,
  };
}

export async function getOverview(institutionId: string) {
  const [families, settings, open, recent] = await Promise.all([
    loadFamilies(institutionId),
    getFeeRecoverySettings(institutionId),
    prisma.aiDraft.findMany({ where: { institutionId, feature: FEATURE, status: { in: OPEN } }, orderBy: { createdAt: 'asc' }, take: 1000 }),
    prisma.aiDraft.findMany({
      where: { institutionId, feature: FEATURE, status: { in: [AiDraftStatus.PUBLISHED, AiDraftStatus.REJECTED] } },
      orderBy: { updatedAt: 'desc' },
      take: 50,
    }),
  ]);
  const amount = Math.round(families.reduce((s, f) => s + f.amount, 0) * 100) / 100;
  return {
    summary: { families: families.length, students: families.reduce((s, f) => s + f.students.length, 0), amount },
    settings,
    drafts: open.map(present),
    recent: recent.map(present),
  };
}

/** Small numbers for the Today card. */
export async function getCardCounts(institutionId: string) {
  const [pending, failed] = await Promise.all([
    prisma.aiDraft.count({ where: { institutionId, feature: FEATURE, status: AiDraftStatus.DRAFT } }),
    prisma.aiDraft.count({ where: { institutionId, feature: FEATURE, status: AiDraftStatus.APPROVED, NOT: { sendError: null } } }),
  ]);
  return { pending, failed };
}

// ── Approve (send) / reject ───────────────────────────────────────────────────

export interface ApproveResult {
  sent: number;
  failed: { id: string; error: string }[];
  /** Already sent, rejected, or being sent by someone else: nothing done. */
  alreadyDone: number;
  /** The family paid everything since the draft was prepared: closed, not sent. */
  paidSince: number;
}

export async function approveRecovery(
  institutionId: string,
  requester: Requester,
  draftIds: string[],
  edits?: Record<string, string>,
): Promise<ApproveResult> {
  const ids = [...new Set(draftIds)];
  const drafts = await prisma.aiDraft.findMany({ where: { institutionId, feature: FEATURE, id: { in: ids } } });
  if (drafts.length !== ids.length) throw new NotFoundError('Draft not found');

  const out: ApproveResult = { sent: 0, failed: [], alreadyDone: 0, paidSince: 0 };
  const batchId = randomUUID();
  for (const d of drafts) {
    const edited = edits?.[d.id]?.trim();
    const content = edited || d.content;
    const review = { reviewedByUserId: requester.sub, reviewedAt: new Date(), content };

    // Claim: only one caller wins this update; everyone else does nothing.
    let claimed = 0;
    if (d.status === AiDraftStatus.DRAFT) {
      claimed = (await prisma.aiDraft.updateMany({ where: { id: d.id, institutionId, status: AiDraftStatus.DRAFT }, data: { ...review, status: AiDraftStatus.APPROVED, sendError: null } })).count;
    } else if (d.status === AiDraftStatus.APPROVED && d.sendError) {
      claimed = (await prisma.aiDraft.updateMany({ where: { id: d.id, institutionId, status: AiDraftStatus.APPROVED, sendError: d.sendError }, data: { ...review, sendError: null } })).count;
    }
    if (!claimed) {
      out.alreadyDone += 1;
      continue;
    }

    const meta = metaOf(d.meta);
    const fail = async (error: string) => {
      await prisma.aiDraft.updateMany({ where: { id: d.id, institutionId }, data: { sendError: error.slice(0, 1000) } });
      out.failed.push({ id: d.id, error });
    };
    if (!meta?.phone || !meta.students.length) {
      await fail('NO_PHONE: this family has no guardian mobile number');
      continue;
    }
    // money-fixes 16: once the SMS send has been attempted, a later error
    // must NOT write sendError (that makes the draft approvable again, and a
    // second approve would send and charge the SMS twice). Such a draft stays
    // APPROVED with no error ("sent, outcome not recorded"): never resent.
    let sendAttempted = false;
    let sentOk = false;
    try {
      const stillOwing = await listDefaulters(institutionId, { studentIds: meta.students.map((s) => s.id), studentStatus: 'ALL', pageSize: 50 });
      if (!stillOwing.items.length) {
        await prisma.aiDraft.updateMany({
          where: { id: d.id, institutionId },
          data: { status: AiDraftStatus.REJECTED, sendError: 'PAID_SINCE: the family has no overdue fees any more; not sent' },
        });
        out.paidSince += 1;
        continue;
      }
      const owing = new Map(stillOwing.items.map((r) => [r.id, r.amountDue]));
      const students = meta.students.map((s) => ({ id: s.id, amountDue: owing.get(s.id) ?? 0 }));
      sendAttempted = true;
      const res = await sendOneReminder({ institutionId, students, phone: meta.phone, body: content, userId: requester.sub, batchId });
      if (res.status === 'SENT') {
        sentOk = true;
        out.sent += 1;
        await prisma.aiDraft.updateMany({ where: { id: d.id, institutionId }, data: { status: AiDraftStatus.PUBLISHED, sendError: null } });
      } else {
        // The provider reported a clear failure (nothing sent / charged): retryable.
        await fail(`${res.status}: ${res.message}`);
      }
    } catch (error) {
      const message = (error as Error).message;
      if (sendAttempted) {
        logger.error('AI fee recovery: error after the SMS send was attempted — draft left APPROVED, never resent', { institutionId, draftId: d.id, error: message });
        if (!sentOk) out.failed.push({ id: d.id, error: `UNCERTAIN: the SMS may have been sent; it will not be resent (${message})` });
      } else {
        logger.error('AI fee recovery: send failed', { institutionId, draftId: d.id, error: message });
        await fail(`FAILED: ${message}`);
      }
    }
  }
  logger.info('AI fee recovery approved', { institutionId, sent: out.sent, failed: out.failed.length, alreadyDone: out.alreadyDone, paidSince: out.paidSince });
  return out;
}

export async function rejectRecovery(institutionId: string, requester: Requester, id: string) {
  const d = await prisma.aiDraft.findFirst({ where: { id, institutionId, feature: FEATURE } });
  if (!d) throw new NotFoundError('Draft not found');
  // A draft being sent right now (APPROVED, no error) cannot be rejected.
  const res = await prisma.aiDraft.updateMany({
    where: { id, institutionId, OR: [{ status: AiDraftStatus.DRAFT }, { status: AiDraftStatus.APPROVED, NOT: { sendError: null } }] },
    data: { status: AiDraftStatus.REJECTED, reviewedByUserId: requester.sub, reviewedAt: new Date() },
  });
  if (!res.count) throw new ConflictError('This reminder was already sent or closed');
  return prisma.aiDraft.findFirstOrThrow({ where: { id, institutionId } });
}

// ── Daily auto-prepare (scheduler) ────────────────────────────────────────────

/** Schools with auto-prepare on and AI in their plan: prepare drafts. Never sends. */
export async function runAutoPrepareAll(now = new Date()) {
  const rows = await prisma.aiSettings.findMany({
    where: { institutionId: { not: null }, feeRecovery: { path: ['autoPrepare'], equals: true } },
    select: { institutionId: true },
  });
  const totals = { schools: 0, created: 0 };
  for (const { institutionId } of rows) {
    if (!institutionId) continue;
    try {
      if (!(await isFeatureEnabled(institutionId, 'ai')).enabled) continue;
      const admin = await prisma.user.findFirst({
        where: { institutionId, role: 'ADMIN', status: 'ACTIVE' },
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      if (!admin) continue;
      const r = await prepareRecovery({ institutionId, userId: admin.id }, { now });
      totals.schools += 1;
      totals.created += r.created;
    } catch (error) {
      logger.error('AI fee recovery auto-prepare: school failed', { institutionId, error: (error as Error).message });
    }
  }
  return totals;
}
