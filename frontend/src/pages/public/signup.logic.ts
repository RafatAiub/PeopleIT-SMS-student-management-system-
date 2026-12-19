// 2026-12-20: small rules for the self-serve sign-up page (tested in __tests__/signup-logic.test.ts).

/** Seconds a school must wait before asking for a new code (server enforces the same). */
export const RESEND_SECONDS = 60;

/** EIIN is optional (coaching centres have none). When given: 4–10 digits. */
export function validateOptionalEIIN(value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (!/^\d+$/.test(v)) return 'Institution Code / EIIN must be numeric';
  if (v.length < 4 || v.length > 10) return 'Institution Code / EIIN must be 4-10 digits';
  return null;
}

export function validateSignupCode(value: string): string | null {
  return /^\d{6}$/.test(value.trim()) ? null : 'Enter the 6-digit code from the email';
}

export function secondsUntilResend(sentAtMs: number, nowMs: number): number {
  return Math.max(0, Math.ceil(RESEND_SECONDS - (nowMs - sentAtMs) / 1000));
}
