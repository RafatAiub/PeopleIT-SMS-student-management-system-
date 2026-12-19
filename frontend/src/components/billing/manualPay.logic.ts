import type { ManualProvider, ManualSubmission } from '@/api/platformBilling.api';

// P1b — client-side mirror of the server's TrxID / phone rules (the server
// re-checks everything) and small shared helpers.

export const MANUAL_PAY_KEY = 'platform-manual-payments';

const TRX_RE: Record<ManualProvider, RegExp> = {
  BKASH: /^[A-Z0-9]{10}$/,
  NAGAD: /^[A-Z0-9]{8,10}$/,
  ROCKET: /^[0-9]{8,12}$/,
  BANK: /^[A-Z0-9]{4,30}$/,
};

export const normalizeTrx = (v: string) => v.replace(/[\s-]+/g, '').toUpperCase();
export const trxLooksValid = (p: ManualProvider, v: string) => TRX_RE[p].test(normalizeTrx(v)) && /\d/.test(normalizeTrx(v));
/** How a provider is named in lists. */
export const providerLabel = (p: ManualProvider) => ({ BKASH: 'bKash', NAGAD: 'Nagad', ROCKET: 'Rocket', BANK: 'Bank transfer' })[p];

export const BD_MOBILE = /^(?:\+?88)?01[3-9]\d{8}$/;

/** Now as a datetime-local value in Asia/Dhaka (UTC+6). */
export const dhakaNow = () => new Date(Date.now() + 6 * 3600_000).toISOString().slice(0, 16);

export const manualStatusVariant = (s: ManualSubmission['status']) => (s === 'APPROVED' ? 'success' : s === 'REJECTED' ? 'danger' : 'warning');

/** The API's validation or business message, else the fallback. */
export function manualApiError(err: unknown, fallback: string): string {
  const data = (err as { response?: { data?: { errors?: Array<{ message?: string }>; message?: string } } })?.response?.data;
  if (Array.isArray(data?.errors) && data.errors[0]?.message) return data.errors[0].message;
  return data?.message || fallback;
}
