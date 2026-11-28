// =============================================================================
// P2b Settings → Fees: pure helpers (no I/O) for the counter discount limit
// and the guardian invoice / payment message templates. Mirrored by
// frontend/src/pages/fees/studentFees/feeSettings.logic.ts for the preview.
// =============================================================================

import { fromPaisa, toPaisa } from './studentFees.logic';

// ── Counter discount limit ──────────────────────────────────────────────────

export type DiscountLimitMode = 'NONE' | 'FIXED' | 'PERCENT';

/**
 * The most a cashier may discount on ONE invoice whose current due is `due`.
 * null = no cap. PERCENT is rounded down to the paisa so the cap never
 * exceeds the stated percentage.
 */
export function discountCap(mode: DiscountLimitMode | string, value: number | null | undefined, due: number): number | null {
  if (mode === 'FIXED' && value !== null && value !== undefined) return fromPaisa(Math.max(0, toPaisa(value)));
  if (mode === 'PERCENT' && value !== null && value !== undefined) {
    return fromPaisa(Math.floor((Math.max(0, toPaisa(due)) * Math.min(100, Math.max(0, value))) / 100));
  }
  return null;
}

export interface DiscountCheck {
  invoiceId: string;
  amount: number;
  cap: number;
}

/** The discounts that go over the cap (empty = all within the limit). */
export function overLimit(
  mode: DiscountLimitMode | string,
  value: number | null | undefined,
  discounts: Array<{ invoiceId: string; amount: number; due: number }>,
): DiscountCheck[] {
  const out: DiscountCheck[] = [];
  for (const d of discounts) {
    const cap = discountCap(mode, value, d.due);
    if (cap !== null && toPaisa(d.amount) > toPaisa(cap)) out.push({ invoiceId: d.invoiceId, amount: d.amount, cap });
  }
  return out;
}

export const isAdminRole = (role: string | null | undefined) => role === 'ADMIN' || role === 'SUPER_ADMIN';

// ── Guardian message templates ──────────────────────────────────────────────

export type GuardianLang = 'BN' | 'EN';
export type GuardianMessageKind = 'INVOICE' | 'PAYMENT';

export const INVOICE_PLACEHOLDERS = ['{student}', '{month}', '{amount}', '{dueDate}', '{school}', '{invoiceNo}'] as const;
export const PAYMENT_PLACEHOLDERS = [...INVOICE_PLACEHOLDERS, '{receiptNo}', '{due}'] as const;

export const DEFAULT_GUARDIAN_TEMPLATES: Record<GuardianMessageKind, Record<GuardianLang, string>> = {
  INVOICE: {
    EN: 'Dear Guardian, {student}\'s fee for {month} is Tk {amount}, due {dueDate}. Invoice {invoiceNo}. - {school}',
    BN: 'সম্মানিত অভিভাবক, {student}-এর {month} মাসের ফি {amount} টাকা, শেষ তারিখ {dueDate}। ইনভয়েস {invoiceNo}। - {school}',
  },
  PAYMENT: {
    EN: 'Received Tk {amount} for {student} ({month}). Receipt {receiptNo}. Due now Tk {due}. Thank you. - {school}',
    BN: '{student}-এর {month} মাসের ফি বাবদ {amount} টাকা পাওয়া গেছে। রসিদ {receiptNo}। বাকি {due} টাকা। ধন্যবাদ। - {school}',
  },
};

export const EMAIL_SUBJECTS: Record<GuardianMessageKind, Record<GuardianLang, string>> = {
  INVOICE: { EN: 'New fee invoice {invoiceNo} - {school}', BN: 'নতুন ফি ইনভয়েস {invoiceNo} - {school}' },
  PAYMENT: { EN: 'Payment received - receipt {receiptNo}', BN: 'ফি পাওয়া গেছে - রসিদ {receiptNo}' },
};

/** The saved template, or the built-in one when blank. */
export function pickTemplate(kind: GuardianMessageKind, lang: GuardianLang, saved: string | null | undefined): string {
  return saved && saved.trim() ? saved : DEFAULT_GUARDIAN_TEMPLATES[kind][lang];
}

/**
 * Replaces {name} placeholders. Unknown placeholders are left as typed (a
 * stray brace never throws or leaks anything).
 */
export function renderGuardianTemplate(template: string, vars: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const v = vars[key];
    return v === undefined || v === null ? whole : String(v);
  });
}

/** Placeholders in `template` that this message kind does not fill. */
export function unknownGuardianPlaceholders(template: string, kind: GuardianMessageKind): string[] {
  const allowed = new Set<string>(kind === 'PAYMENT' ? PAYMENT_PLACEHOLDERS : INVOICE_PLACEHOLDERS);
  const found = template.match(/\{\w+\}/g) ?? [];
  return [...new Set(found.filter((p) => !allowed.has(p)))];
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
const DHAKA_OFFSET_MS = 6 * 60 * 60 * 1000;

/** "December 2026" / "ডিসেম্বর 2026" from YYYY-MM. */
export function monthText(period: string, lang: GuardianLang): string {
  const [y, m] = period.split('-').map(Number);
  const names = lang === 'BN' ? MONTHS_BN : MONTHS_EN;
  return `${names[(m || 1) - 1]} ${y}`;
}

/** YYYY-MM of a date in Asia/Dhaka. */
export function dhakaPeriod(d: Date): string {
  const x = new Date(d.getTime() + DHAKA_OFFSET_MS);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, '0')}`;
}

/** "10 December 2026" / "10 ডিসেম্বর 2026" (Asia/Dhaka). */
export function dateText(d: Date, lang: GuardianLang): string {
  const x = new Date(d.getTime() + DHAKA_OFFSET_MS);
  const names = lang === 'BN' ? MONTHS_BN : MONTHS_EN;
  return `${x.getUTCDate()} ${names[x.getUTCMonth()]} ${x.getUTCFullYear()}`;
}

/** Whole taka without decimals, paisa only when present: 1300 → "1,300", 12.5 → "12.50". */
export function takaText(n: number): string {
  const p = toPaisa(n);
  const whole = Math.trunc(p / 100);
  const frac = Math.abs(p % 100);
  const w = whole.toLocaleString('en-US');
  return frac ? `${w}.${String(frac).padStart(2, '0')}` : w;
}

/** Sample values for the Settings preview. */
export function sampleVars(lang: GuardianLang, school: string): Record<string, string> {
  return {
    student: lang === 'BN' ? 'আয়েশা রহমান' : 'Ayesha Rahman',
    month: monthText('2026-12', lang),
    amount: takaText(1300),
    dueDate: dateText(new Date(Date.UTC(2026, 11, 10)), lang),
    school,
    invoiceNo: 'INV-2026-000123',
    receiptNo: 'RCP-2026-000045',
    due: takaText(0),
  };
}
