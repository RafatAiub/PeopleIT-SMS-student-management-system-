// =============================================================================
// trx-receipt: TrxID format check, shared by parent fee TrxIDs (manualFee) and
// schools paying PeopleNIT (platformBilling.manual). Pure; tested by
// tests/trx-receipt.test.ts. The frontend copy is
// frontend/src/pages/fees/manualPay/trxFormat.ts (same table).
//
// A mismatch is a WARNING stored as `formatWarning`, never a block. The shapes
// are a best guess until checked against real receipts: change them in this
// one table (and the frontend copy).
// =============================================================================

export type TrxProvider = 'BKASH' | 'NAGAD' | 'ROCKET';

const TRX_FORMATS: Record<TrxProvider, { pattern: RegExp; expected: string }> = {
  BKASH: { pattern: /^[A-Z0-9]{10}$/, expected: '10 letters and numbers' },
  NAGAD: { pattern: /^[A-Z0-9]{8}$/, expected: '8 letters and numbers' },
  ROCKET: { pattern: /^[0-9]{10}$/, expected: '10 digits' },
};

/** Strips spaces and dashes the way people copy a TrxID, and upper-cases. */
export function normalizeTrxId(raw: string): string {
  return String(raw ?? '').replace(/[\s-]+/g, '').toUpperCase();
}

/** Could this be a TrxID at all (6-30 letters/digits)? Anything else is refused outright. */
export function isPlausibleTrxId(raw: string): boolean {
  return /^[A-Z0-9]{6,30}$/.test(normalizeTrxId(raw));
}

/** ok = matches the provider's usual shape and has at least one digit. */
export function checkTrxId(provider: TrxProvider, raw: string): { normalized: string; ok: boolean; expected: string } {
  const normalized = normalizeTrxId(raw);
  const f = TRX_FORMATS[provider];
  return { normalized, ok: f.pattern.test(normalized) && /\d/.test(normalized), expected: f.expected };
}
