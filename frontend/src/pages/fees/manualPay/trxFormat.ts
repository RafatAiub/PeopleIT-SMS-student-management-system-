/**
 * trx-receipt: TrxID format check, a copy of backend/src/modules/fees/manual/trxFormat.ts
 * (same table, same results; the server decides and stores `formatWarning`).
 * A mismatch is a WARNING, never a block. The shapes are a best guess until
 * checked against real receipts: change them here AND in the backend file.
 */
export type TrxProvider = 'BKASH' | 'NAGAD' | 'ROCKET';

const TRX_FORMATS: Record<TrxProvider, { pattern: RegExp; expected: string }> = {
  BKASH: { pattern: /^[A-Z0-9]{10}$/, expected: '10 letters and numbers' },
  NAGAD: { pattern: /^[A-Z0-9]{8}$/, expected: '8 letters and numbers' },
  ROCKET: { pattern: /^[0-9]{10}$/, expected: '10 digits' },
};

/** English hint per provider (translate with t()). */
export const TRX_EXPECTED: Record<TrxProvider, string> = {
  BKASH: TRX_FORMATS.BKASH.expected,
  NAGAD: TRX_FORMATS.NAGAD.expected,
  ROCKET: TRX_FORMATS.ROCKET.expected,
};

/** Strips spaces and dashes the way people copy a TrxID, and upper-cases. */
export function normalizeTrxId(raw: string): string {
  return String(raw ?? '').replace(/[\s-]+/g, '').toUpperCase();
}

/** Could this be a TrxID at all? (6-30 letters/digits). Anything else is refused. */
export function isPlausibleTrxId(raw: string): boolean {
  return /^[A-Z0-9]{6,30}$/.test(normalizeTrxId(raw));
}

export function checkTrxId(provider: TrxProvider, raw: string): { normalized: string; ok: boolean; expected: string } {
  const normalized = normalizeTrxId(raw);
  const f = TRX_FORMATS[provider];
  return { normalized, ok: f.pattern.test(normalized) && /\d/.test(normalized), expected: f.expected };
}

// ── Receipt screenshot ──────────────────────────────────────────────────────

export const RECEIPT_MAX_BYTES = 5 * 1024 * 1024;
export const RECEIPT_ACCEPT = 'image/jpeg,image/png,image/webp,image/gif,image/heic,application/pdf,.jpg,.jpeg,.png,.webp,.gif,.heic,.pdf';
const RECEIPT_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'pdf']);

/**
 * null when the file may be attached; 'type' for anything but an image/PDF;
 * 'size' for a PDF over 5 MB. Photos are compressed in the browser before
 * upload, so their size is left to the server (413 over 5 MB).
 */
export function receiptFileProblem(file: { name: string; type?: string; size: number }): 'type' | 'size' | null {
  const dot = file.name.lastIndexOf('.');
  const ext = dot > 0 ? file.name.slice(dot + 1).toLowerCase() : '';
  const type = (file.type || '').toLowerCase();
  if (!RECEIPT_EXT.has(ext)) return 'type';
  if (type && type !== 'application/octet-stream' && !type.startsWith('image/') && type !== 'application/pdf') return 'type';
  if (ext === 'pdf' && file.size > RECEIPT_MAX_BYTES) return 'size';
  return null;
}
