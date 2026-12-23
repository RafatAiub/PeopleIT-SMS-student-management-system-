// =============================================================================
// P1b manual bKash / Nagad / Rocket payments — pure rules (no DB), unit-tested
// in tests/p1b-manual-pay.test.ts.
// =============================================================================

export type ManualProvider = 'BKASH' | 'NAGAD' | 'ROCKET' | 'BANK';
export const MANUAL_PROVIDERS: readonly ManualProvider[] = ['BKASH', 'NAGAD', 'ROCKET', 'BANK'];
export type ReceiverType = 'PERSONAL' | 'MERCHANT' | 'AGENT';
export const RECEIVER_TYPES: readonly ReceiverType[] = ['PERSONAL', 'MERCHANT', 'AGENT'];

/**
 * Transaction ID shapes as printed in the providers' confirmation SMS/app:
 *  - bKash: 10 letters/digits (e.g. 9GH4K2L1MZ)
 *  - Nagad: 8–10 letters/digits (e.g. 71FTXH2K)
 *  - Rocket: 8–12 digits
 *  - Bank transfer: the bank's reference, 4–30 letters/digits
 * Deliberately a little lenient — the super-admin still checks the statement.
 * trx-receipt: wallet TrxIDs are now checked by fees/manual/trxFormat.ts
 * (warning only); isValidTrxId is used for bank references.
 */
const TRX_RE: Record<ManualProvider, RegExp> = {
  BKASH: /^[A-Z0-9]{10}$/,
  NAGAD: /^[A-Z0-9]{8,10}$/,
  ROCKET: /^[0-9]{8,12}$/,
  BANK: /^[A-Z0-9]{4,30}$/,
};

export const TRX_HINT: Record<ManualProvider, string> = {
  BKASH: '10 letters/digits, e.g. 9GH4K2L1MZ',
  NAGAD: '8 letters/digits, e.g. 71FTXH2K',
  ROCKET: '10 digits',
  BANK: 'the bank reference, 4–30 letters/digits',
};

/** Upper-cases and strips spaces/dashes the way people copy a TrxID. */
export function normalizeTrxId(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

export function isValidTrxId(provider: ManualProvider, raw: string): boolean {
  const v = normalizeTrxId(raw);
  // Must contain at least one digit (rules out words typed by mistake).
  return TRX_RE[provider].test(v) && /\d/.test(v);
}

export const PROVIDER_LABEL: Record<ManualProvider, string> = { BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket', BANK: 'Bank transfer' };

/** PlatformPayment.method used when a submission is approved. */
export function platformMethodFor(provider: ManualProvider): 'BKASH_PERSONAL' | 'NAGAD_PERSONAL' | 'BANK_TRANSFER' | 'OTHER' {
  if (provider === 'BKASH') return 'BKASH_PERSONAL';
  if (provider === 'BANK') return 'BANK_TRANSFER';
  if (provider === 'NAGAD') return 'NAGAD_PERSONAL';
  return 'OTHER';
}

/** The replay guard stored in gatewayValId (unique) on the credited row. */
export function manualValId(provider: ManualProvider, trxId: string): string {
  return `P1B:${provider}:${normalizeTrxId(trxId)}`;
}

/**
 * Parses "YYYY-MM-DDTHH:mm" (a datetime-local value, Asia/Dhaka, UTC+6, no
 * DST) or "YYYY-MM-DD" (noon Dhaka) or a full ISO timestamp.
 */
export function parseDhakaDateTime(raw: string): Date | null {
  const s = raw.trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(s);
  if (m) {
    const [, y, mo, d, h, mi] = m.map(Number) as unknown as number[];
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59) return null;
    return new Date(Date.UTC(y, mo - 1, d, h - 6, mi));
  }
  m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m) {
    const [, y, mo, d] = m.map(Number) as unknown as number[];
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
    return new Date(Date.UTC(y, mo - 1, d, 6, 0));
  }
  if (/^\d{4}-\d{2}-\d{2}T.*(Z|[+-]\d{2}:?\d{2})$/.test(s)) {
    const d = new Date(s);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export const MAX_PAID_AGE_DAYS = 60;
export const MAX_PENDING_PER_SCHOOL = 5;

/** Why a "paid at" time is not acceptable, or null when it is. */
export function paidAtProblem(paidAt: Date, now: Date): string | null {
  if (paidAt.getTime() > now.getTime() + 10 * 60 * 1000) return 'The payment time cannot be in the future';
  if (now.getTime() - paidAt.getTime() > MAX_PAID_AGE_DAYS * 24 * 60 * 60 * 1000) {
    return `Payments older than ${MAX_PAID_AGE_DAYS} days cannot be submitted. Please contact PeopleNIT`;
  }
  return null;
}

/**
 * Amount rules (paisa). Invoice: more than zero and not above the due (less
 * = a partial payment, allowed with a warning). SMS pack: exactly the price.
 */
export function amountProblem(kind: 'INVOICE' | 'SMS_PACK', amountPaisa: number, expectedPaisa: number): string | null {
  if (amountPaisa <= 0) return 'Amount must be greater than zero';
  if (kind === 'SMS_PACK') {
    return amountPaisa === expectedPaisa ? null : `Send exactly ৳${(expectedPaisa / 100).toFixed(2).replace(/\.00$/, '')} for this pack`;
  }
  if (amountPaisa > expectedPaisa) return `Amount is more than the due of ৳${(expectedPaisa / 100).toFixed(2).replace(/\.00$/, '')}`;
  return null;
}

export interface ManualSettingsShape {
  enabled: boolean;
  bkashNumber: string | null;
  nagadNumber: string | null;
  rocketNumber: string | null;
  bankAccountNumber?: string | null;
}

/** Providers a school can pay with right now (enabled + a number set). */
export function availableProviders(s: ManualSettingsShape | null): ManualProvider[] {
  if (!s || !s.enabled) return [];
  const out: ManualProvider[] = [];
  if (s.bkashNumber) out.push('BKASH');
  if (s.nagadNumber) out.push('NAGAD');
  if (s.rocketNumber) out.push('ROCKET');
  if (s.bankAccountNumber) out.push('BANK');
  return out;
}

/** Bank transfers name the sender (person, firm or account) instead of a mobile number. */
export function bankSenderProblem(raw: string): string | null {
  const v = raw.trim();
  return v.length >= 2 && v.length <= 80 ? null : "Enter the sender's name or account (2–80 characters)";
}

export const DEFAULT_INSTRUCTIONS_EN = [
  'Open your bKash / Nagad app (or dial *247# / *167#).',
  'Choose "Send Money" for a Personal number, or "Payment" for a Merchant number.',
  'Enter the PeopleNIT number shown above and the exact amount.',
  'In "Reference", write the reference shown above (your invoice number).',
  'Confirm with your PIN, then copy the TrxID from the confirmation SMS.',
  'Fill in the form below. We verify it, usually within one working day.',
].join('\n');

export const DEFAULT_INSTRUCTIONS_BN = [
  'বিকাশ / নগদ অ্যাপ খুলুন (অথবা *247# / *167# ডায়াল করুন)।',
  'পার্সোনাল নম্বরে "সেন্ড মানি", মার্চেন্ট নম্বরে "পেমেন্ট" বেছে নিন।',
  'উপরের PeopleNIT নম্বর ও ঠিক পরিমাণ টাকা লিখুন।',
  '"রেফারেন্স"-এ উপরের রেফারেন্স (আপনার ইনভয়েস নম্বর) লিখুন।',
  'পিন দিয়ে নিশ্চিত করুন, তারপর নিশ্চিতকরণ এসএমএস থেকে TrxID কপি করুন।',
  'নিচের ফর্মটি পূরণ করুন। আমরা সাধারণত এক কর্মদিবসের মধ্যে যাচাই করি।',
].join('\n');
