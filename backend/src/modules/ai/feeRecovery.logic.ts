// =============================================================================
// AI fee recovery — pure rules (no DB, no network). Unit-tested in
// tests/ai-fee-recovery-logic.test.ts.
//
//   groupFamilies  one family per primary-guardian phone: siblings merged,
//                  amounts summed, oldest overdue days = max.
//   skipReason     why a family gets no draft (no phone, below the minimum,
//                  reminded inside the shared gap).
//   SMS text       the AI writes a TEMPLATE with placeholders (one call per
//                  prepare, never per family); amounts and names are filled
//                  in here, so the model never sees or invents figures.
// =============================================================================

import { normalizeBdMobile } from '../../utils/phone';
import type { DefaulterRow } from '../fee-dues/dues.service';
import type { Lang, Tone } from './ai.templates';

const DAY_MS = 86_400_000;

export interface FamilyStudent {
  id: string;
  name: string;
  firstName: string;
  className: string | null;
  sectionName: string | null;
  amountDue: number;
}

export interface FamilyDue {
  /** Normalised phone, or `nophone:<studentId>` when there is none. */
  key: string;
  phone: string | null;
  guardianName: string | null;
  students: FamilyStudent[];
  /** The child owing most (ties: first seen); the draft's entityId. */
  primaryStudentId: string;
  amount: number;
  oldestOverdueDays: number;
  lastRemindedAt: Date | null;
}

export type SkipReason = 'NO_PHONE' | 'RECENTLY_REMINDED' | 'BELOW_MIN';

const round2 = (n: number) => Math.round(n * 100) / 100;

function overdueDays(oldest: Date | null, now: Date): number {
  if (!oldest) return 0;
  return Math.max(0, Math.floor((now.getTime() - oldest.getTime()) / DAY_MS));
}

export function groupFamilies(rows: DefaulterRow[], now: Date = new Date()): FamilyDue[] {
  const byKey = new Map<string, FamilyDue>();
  for (const r of rows) {
    const phone = normalizeBdMobile(r.guardianPhone);
    const key = phone ?? `nophone:${r.id}`;
    const student: FamilyStudent = {
      id: r.id,
      name: r.name,
      firstName: r.name.split(/\s+/)[0] || r.name,
      className: r.className,
      sectionName: r.sectionName,
      amountDue: r.amountDue,
    };
    const days = overdueDays(r.oldestDueDate, now);
    const f = byKey.get(key);
    if (!f) {
      byKey.set(key, {
        key,
        phone,
        guardianName: r.guardianName,
        students: [student],
        primaryStudentId: r.id,
        amount: round2(r.amountDue),
        oldestOverdueDays: days,
        lastRemindedAt: r.lastRemindedAt,
      });
      continue;
    }
    f.students.push(student);
    f.amount = round2(f.amount + r.amountDue);
    f.oldestOverdueDays = Math.max(f.oldestOverdueDays, days);
    if (r.lastRemindedAt && (!f.lastRemindedAt || r.lastRemindedAt > f.lastRemindedAt)) f.lastRemindedAt = r.lastRemindedAt;
    const primary = f.students.find((s) => s.id === f.primaryStudentId)!;
    if (r.amountDue > primary.amountDue) f.primaryStudentId = r.id;
    if (!f.guardianName && r.guardianName) f.guardianName = r.guardianName;
  }
  return [...byKey.values()];
}

export function skipReason(f: FamilyDue, opts: { minDaysBetween: number; minAmount: number; now: Date }): SkipReason | null {
  if (!f.phone) return 'NO_PHONE';
  if (f.amount < opts.minAmount) return 'BELOW_MIN';
  if (opts.minDaysBetween > 0 && f.lastRemindedAt && opts.now.getTime() - f.lastRemindedAt.getTime() < opts.minDaysBetween * DAY_MS) {
    return 'RECENTLY_REMINDED';
  }
  return null;
}

// ── SMS text ──────────────────────────────────────────────────────────────────

export const PLACEHOLDERS = ['students', 'amount', 'days', 'school'] as const;

export function builtinTemplate(language: Lang, tone: Tone): string {
  if (language === 'bn') {
    const lead = tone === 'urgent' ? 'জরুরি: ' : tone === 'friendly' ? 'প্রিয় অভিভাবক, ' : 'সম্মানিত অভিভাবক, ';
    return `${lead}{students}-এর বকেয়া ফি ৳{amount}। অনুগ্রহ করে দ্রুত পরিশোধ করুন। - {school}`;
  }
  const lead = tone === 'urgent' ? 'URGENT: ' : tone === 'friendly' ? 'Hello! ' : 'Dear Guardian, ';
  return `${lead}{students}'s fee of BDT {amount} is overdue. Please pay at your earliest convenience. - {school}`;
}

/** "Rahim", "Rahim & Karima", "Rahim, Karima & Sumon". */
export function joinNames(names: string[], language: Lang): string {
  if (names.length <= 1) return names[0] ?? '';
  const and = language === 'bn' ? ' ও ' : ' & ';
  return `${names.slice(0, -1).join(', ')}${and}${names[names.length - 1]}`;
}

export function renderRecovery(template: string, vars: { students: string; amount: number; days: number; school: string }): string {
  const values: Record<string, string> = {
    students: vars.students,
    amount: new Intl.NumberFormat('en-IN').format(Math.round(vars.amount)),
    days: String(vars.days),
    school: vars.school,
  };
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in values ? values[k] : m)).replace(/\s+/g, ' ').trim();
}

/**
 * The model's template, tidied, or null when it cannot be trusted: it must
 * keep {students} and {amount}, use no other placeholder and contain no
 * digits of its own (an invented amount or date would go to every family).
 */
export function usableAiTemplate(raw: string): string | null {
  const t = raw.replace(/^["'“]+|["'”]+$/g, '').replace(/\s+/g, ' ').trim();
  if (!t || t.length > 480) return null;
  const used = [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  if (!used.includes('students') || !used.includes('amount')) return null;
  if (used.some((k) => !(PLACEHOLDERS as readonly string[]).includes(k))) return null;
  if (/[0-9০-৯]/.test(t.replace(/\{\w+\}/g, ''))) return null;
  return t;
}
