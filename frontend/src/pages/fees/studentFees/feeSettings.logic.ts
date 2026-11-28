// P2b Settings → Fees: pure helpers for the counter discount limit and the
// guardian message templates. Mirrors backend
// modules/fees/student-fees/studentFees.p2b.logic.ts (keep the two in step).
import { fromPaisa, toPaisa } from './studentFees.logic';

export type DiscountLimitMode = 'NONE' | 'FIXED' | 'PERCENT';
export type GuardianLang = 'BN' | 'EN';
export type GuardianMessageKind = 'INVOICE' | 'PAYMENT';

/** Most a cashier may discount on one invoice with this due (null = no cap). */
export function discountCap(mode: DiscountLimitMode, value: number | null | undefined, due: number): number | null {
  if (mode === 'FIXED' && value !== null && value !== undefined) return fromPaisa(Math.max(0, toPaisa(value)));
  if (mode === 'PERCENT' && value !== null && value !== undefined) {
    return fromPaisa(Math.floor((Math.max(0, toPaisa(due)) * Math.min(100, Math.max(0, value))) / 100));
  }
  return null;
}

export const INVOICE_PLACEHOLDERS = ['{student}', '{month}', '{amount}', '{dueDate}', '{school}', '{invoiceNo}'];
export const PAYMENT_PLACEHOLDERS = [...INVOICE_PLACEHOLDERS, '{receiptNo}', '{due}'];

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

export function renderGuardianTemplate(template: string, vars: Record<string, string | number | null | undefined>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => {
    const v = vars[key];
    return v === undefined || v === null ? whole : String(v);
  });
}

export function unknownGuardianPlaceholders(template: string, kind: GuardianMessageKind): string[] {
  const allowed = new Set(kind === 'PAYMENT' ? PAYMENT_PLACEHOLDERS : INVOICE_PLACEHOLDERS);
  const found = template.match(/\{\w+\}/g) ?? [];
  return [...new Set(found.filter((p) => !allowed.has(p)))];
}

const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const MONTHS_BN = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];

export function takaText(n: number): string {
  const p = toPaisa(n);
  const whole = Math.trunc(p / 100);
  const frac = Math.abs(p % 100);
  const w = whole.toLocaleString('en-US');
  return frac ? `${w}.${String(frac).padStart(2, '0')}` : w;
}

/** Sample values for the preview (same as the server's sample). */
export function sampleVars(lang: GuardianLang, school: string): Record<string, string> {
  const months = lang === 'BN' ? MONTHS_BN : MONTHS_EN;
  return {
    student: lang === 'BN' ? 'আয়েশা রহমান' : 'Ayesha Rahman',
    month: `${months[11]} 2026`,
    amount: takaText(1300),
    dueDate: `10 ${months[11]} 2026`,
    school,
    invoiceNo: 'INV-2026-000123',
    receiptNo: 'RCP-2026-000045',
    due: takaText(0),
  };
}

/** Machine-readable code on an API error (422 discount limit, …). */
export function apiErrorCode(err: unknown): string | null {
  const d = (err as { response?: { data?: { code?: string; errors?: { code?: string } } } })?.response?.data;
  return d?.errors?.code ?? d?.code ?? null;
}
