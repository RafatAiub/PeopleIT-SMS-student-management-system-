// =============================================================================
// Track H: cheap Bangla output check. Pure, no I/O: unit-tested in
// tests/ai-config-logic.test.ts.
//
// Free models often answer a Bangla request in English, mix scripts, or
// return mojibake (UTF-8 Bangla decoded as Latin-1, e.g. "à¦¬à¦¾"). The check:
//   1. letters only: Bangla script (U+0980–U+09FF) vs Latin letters;
//   2. fail when the Bangla share is below MIN_BANGLA_SHARE (English names
//      and terms like "GPA" are fine, a whole English answer is not);
//   3. fail on any mojibake pattern, whatever the share.
// =============================================================================

export const MIN_BANGLA_SHARE = 0.6;
/** Below this many letters the text is too short to judge (e.g. "A+"): passes. */
export const MIN_LETTERS = 8;

export type BanglaIssue = 'EMPTY' | 'TOO_MUCH_LATIN' | 'MOJIBAKE';

export interface BanglaCheck {
  ok: boolean;
  /** Bangla letters / (Bangla + Latin letters), 0..1. */
  banglaShare: number;
  banglaLetters: number;
  latinLetters: number;
  issue: BanglaIssue | null;
}

const BANGLA_RE = /[ঀ-৿]/g;
const LATIN_RE = /[A-Za-zÀ-ɏ]/g;

// UTF-8 Bangla read as Latin-1/CP1252 starts every character with "à¦" or "à§";
// U+FFFD is the replacement character; "Ã" + a Latin-1 symbol is generic
// double-encoding; a run of "?" is what a lossy charset conversion leaves.
const MOJIBAKE_RES = [/à[¦§]/, /�/, /Ã[\u0080-¿]/, /\?{4,}/];

export function hasMojibake(text: string): boolean {
  return MOJIBAKE_RES.some((re) => re.test(text));
}

export function checkBangla(text: string | null | undefined): BanglaCheck {
  const t = (text ?? '').trim();
  if (!t) return { ok: false, banglaShare: 0, banglaLetters: 0, latinLetters: 0, issue: 'EMPTY' };
  const banglaLetters = (t.match(BANGLA_RE) ?? []).length;
  const latinLetters = (t.match(LATIN_RE) ?? []).length;
  const total = banglaLetters + latinLetters;
  const banglaShare = total === 0 ? 0 : Math.round((banglaLetters / total) * 1000) / 1000;
  const base = { banglaShare, banglaLetters, latinLetters };
  if (hasMojibake(t)) return { ok: false, ...base, issue: 'MOJIBAKE' };
  if (total < MIN_LETTERS) return { ok: true, ...base, issue: null };
  if (banglaShare < MIN_BANGLA_SHARE) return { ok: false, ...base, issue: 'TOO_MUCH_LATIN' };
  return { ok: true, ...base, issue: null };
}

/** The better of two attempts: a passing one wins, else the higher Bangla share. */
export function betterBangla(a: BanglaCheck, b: BanglaCheck): 'a' | 'b' {
  if (a.ok !== b.ok) return a.ok ? 'a' : 'b';
  return b.banglaShare > a.banglaShare ? 'b' : 'a';
}
