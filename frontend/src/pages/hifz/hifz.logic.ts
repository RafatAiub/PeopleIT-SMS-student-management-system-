/**
 * T15 Hifz - pure helpers (no React, no network). Tested by
 * pages/hifz/__tests__/hifz-logic.test.ts.
 *
 * The Quran reference data (114 surahs) comes from GET /hifz/quran, so every
 * helper that needs it takes the `surahs` list as an argument.
 */

export type EntryType = 'SABAQ' | 'SABQI' | 'MANZIL';
export type EntryStatus = 'DONE' | 'NOT_READY' | 'ABSENT';
export type ParaStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'MEMORIZED' | 'TESTED';

export const ENTRY_TYPES: EntryType[] = ['SABAQ', 'SABQI', 'MANZIL'];
export const ENTRY_STATUSES: EntryStatus[] = ['DONE', 'NOT_READY', 'ABSENT'];
export const TOTAL_AYAHS = 6236;

export interface SurahLike {
  number: number;
  ayahCount: number;
}

// -- Surah / ayah validation --------------------------------------------------

export function ayahCountOf(surahs: readonly SurahLike[], surah: number | null | undefined): number {
  if (!surah) return 0;
  return surahs.find((s) => s.number === surah)?.ayahCount ?? 0;
}

/** Keeps an ayah inside 1..ayahCount of its surah (null stays null). */
export function clampAyah(surahs: readonly SurahLike[], surah: number | null | undefined, ayah: number | null | undefined): number | null {
  if (ayah == null || !Number.isFinite(ayah)) return null;
  const max = ayahCountOf(surahs, surah);
  const n = Math.max(1, Math.floor(ayah));
  return max ? Math.min(max, n) : n;
}

export function isValidPosition(surahs: readonly SurahLike[], surah: number | null | undefined, ayah: number | null | undefined): boolean {
  if (!surah || !ayah) return false;
  const max = ayahCountOf(surahs, surah);
  return max > 0 && Number.isInteger(ayah) && ayah >= 1 && ayah <= max;
}

/** 1-based index of surah:ayah in mushaf order (1..6236), or null if invalid. */
export function ayahIndex(surahs: readonly SurahLike[], surah: number, ayah: number): number | null {
  if (!isValidPosition(surahs, surah, ayah)) return null;
  let before = 0;
  for (const s of surahs) {
    if (s.number >= surah) break;
    before += s.ayahCount;
  }
  return before + ayah;
}

export type RangeError = 'incomplete' | 'invalid' | 'order';
export interface RangeFields {
  fromSurah?: number | null;
  fromAyah?: number | null;
  toSurah?: number | null;
  toAyah?: number | null;
}

/** A range is either completely empty (fine), or four valid fields with from <= to. */
export function validateRange(surahs: readonly SurahLike[], r: RangeFields): { ok: true } | { ok: false; error: RangeError } {
  const vals = [r.fromSurah, r.fromAyah, r.toSurah, r.toAyah];
  const filled = vals.filter((v) => v != null).length;
  if (filled === 0) return { ok: true };
  if (filled < 4) return { ok: false, error: 'incomplete' };
  if (!isValidPosition(surahs, r.fromSurah, r.fromAyah) || !isValidPosition(surahs, r.toSurah, r.toAyah)) return { ok: false, error: 'invalid' };
  const a = ayahIndex(surahs, r.fromSurah as number, r.fromAyah as number) as number;
  const b = ayahIndex(surahs, r.toSurah as number, r.toAyah as number) as number;
  return a <= b ? { ok: true } : { ok: false, error: 'order' };
}

/** The ayah after surah:ayah, rolling into the next surah; null after 114:6. */
export function nextPosition(surahs: readonly SurahLike[], surah: number, ayah: number): { surah: number; ayah: number } | null {
  if (!isValidPosition(surahs, surah, ayah)) return null;
  if (ayah < ayahCountOf(surahs, surah)) return { surah, ayah: ayah + 1 };
  const next = surahs.find((s) => s.number === surah + 1);
  return next ? { surah: next.number, ayah: 1 } : null;
}

// -- Daily-entry drafts and change diffing ------------------------------------

export interface Draft {
  /** null: nothing recorded for this type yet. */
  status: EntryStatus | null;
  fromSurah: number | null;
  fromAyah: number | null;
  toSurah: number | null;
  toAyah: number | null;
  mistakes: number;
  hesitations: number;
  grade: string;
  note: string;
}

export interface EntryLike {
  status: EntryStatus;
  fromSurah?: number | null;
  fromAyah?: number | null;
  toSurah?: number | null;
  toAyah?: number | null;
  mistakes?: number | null;
  hesitations?: number | null;
  grade?: string | null;
  note?: string | null;
}

export const EMPTY_DRAFT: Draft = {
  status: null, fromSurah: null, fromAyah: null, toSurah: null, toAyah: null, mistakes: 0, hesitations: 0, grade: '', note: '',
};

/** Draft for a saved entry, or an empty one prefilled with `from`. */
export function toDraft(entry: EntryLike | undefined | null, prefillFrom?: { surah: number; ayah: number } | null): Draft {
  if (entry) {
    return {
      status: entry.status,
      fromSurah: entry.fromSurah ?? null,
      fromAyah: entry.fromAyah ?? null,
      toSurah: entry.toSurah ?? null,
      toAyah: entry.toAyah ?? null,
      mistakes: entry.mistakes ?? 0,
      hesitations: entry.hesitations ?? 0,
      grade: entry.grade ?? '',
      note: entry.note ?? '',
    };
  }
  return { ...EMPTY_DRAFT, fromSurah: prefillFrom?.surah ?? null, fromAyah: prefillFrom?.ayah ?? null };
}

/** Where a new Sabaq should start: right after the end of the last one. */
export function prefillFromLastSabaq(surahs: readonly SurahLike[], last: EntryLike | null | undefined): { surah: number; ayah: number } | null {
  if (!last || last.toSurah == null || last.toAyah == null) return null;
  return nextPosition(surahs, last.toSurah, last.toAyah);
}

export function draftsEqual(a: Draft, b: Draft): boolean {
  return (
    a.status === b.status && a.fromSurah === b.fromSurah && a.fromAyah === b.fromAyah && a.toSurah === b.toSurah && a.toAyah === b.toAyah &&
    a.mistakes === b.mistakes && a.hesitations === b.hesitations && a.grade === b.grade && a.note.trim() === b.note.trim()
  );
}

export interface DraftKey {
  studentId: string;
  type: EntryType;
}

export const draftId = (k: DraftKey) => `${k.studentId}:${k.type}`;

export interface EntryPayload {
  studentId: string;
  type: EntryType;
  status: EntryStatus;
  fromSurah?: number;
  fromAyah?: number;
  toSurah?: number;
  toAyah?: number;
  mistakes?: number;
  hesitations?: number;
  grade?: string;
  note?: string;
}

/**
 * Only changed rows are sent: a draft with a status that differs from its
 * baseline (the saved entry, or the empty/prefilled draft). Untouched rows and
 * rows without a status are skipped. Absent / not-ready rows carry no range.
 */
export function changedEntries(keys: readonly DraftKey[], drafts: Record<string, Draft>, baselines: Record<string, Draft>): EntryPayload[] {
  const out: EntryPayload[] = [];
  for (const k of keys) {
    const id = draftId(k);
    const d = drafts[id];
    const base = baselines[id];
    if (!d || d.status == null) continue;
    if (base && draftsEqual(d, base)) continue;
    const p: EntryPayload = { studentId: k.studentId, type: k.type, status: d.status };
    if (d.status === 'DONE') {
      if (d.fromSurah != null) p.fromSurah = d.fromSurah;
      if (d.fromAyah != null) p.fromAyah = d.fromAyah;
      if (d.toSurah != null) p.toSurah = d.toSurah;
      if (d.toAyah != null) p.toAyah = d.toAyah;
      p.mistakes = d.mistakes;
      p.hesitations = d.hesitations;
      if (d.grade) p.grade = d.grade;
    }
    if (d.note.trim()) p.note = d.note.trim();
    out.push(p);
  }
  return out;
}

/** "Mark all present": every draft without a status becomes DONE; recorded ones are left alone. */
export function markAllPresent(drafts: Record<string, Draft>): Record<string, Draft> {
  const out: Record<string, Draft> = {};
  for (const [k, d] of Object.entries(drafts)) out[k] = d.status == null ? { ...d, status: 'DONE' } : d;
  return out;
}

/** First range problem for a draft that is marked Done, or null. */
export function draftProblem(surahs: readonly SurahLike[], d: Draft): RangeError | null {
  if (d.status !== 'DONE') return null;
  const r = validateRange(surahs, d);
  return r.ok ? null : r.error;
}

// -- Para colours / status ----------------------------------------------------

export const PARA_STATUSES: ParaStatus[] = ['NOT_STARTED', 'IN_PROGRESS', 'MEMORIZED', 'TESTED'];

/** Tailwind classes per status. Tinted backgrounds with dark text, never white on brand orange. */
export const PARA_TONE: Record<ParaStatus, { cell: string; dot: string }> = {
  NOT_STARTED: { cell: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-white/5 dark:text-slate-300 dark:border-white/10', dot: 'bg-slate-300' },
  IN_PROGRESS: { cell: 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30', dot: 'bg-amber-400' },
  MEMORIZED: { cell: 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30', dot: 'bg-emerald-500' },
  TESTED: { cell: 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/30', dot: 'bg-sky-500' },
};

/** The server accepts IN_PROGRESS | MEMORIZED | TESTED; NOT_STARTED is display-only. */
export const SETTABLE_PARA_STATUSES: ParaStatus[] = ['IN_PROGRESS', 'MEMORIZED', 'TESTED'];

export function paraTone(status: ParaStatus | undefined | null) {
  return PARA_TONE[status ?? 'NOT_STARTED'] ?? PARA_TONE.NOT_STARTED;
}

/** Always 30 cells, ordered 1..30, filling gaps with NOT_STARTED. */
export function normalizeParas<T extends { para: number; status: ParaStatus }>(paras: readonly T[] | undefined | null): { para: number; status: ParaStatus; testScore?: number; completedAt?: string }[] {
  const byPara = new Map((paras ?? []).map((p) => [p.para, p]));
  return Array.from({ length: 30 }, (_, i) => byPara.get(i + 1) ?? { para: i + 1, status: 'NOT_STARTED' as ParaStatus });
}

export function countMemorized(paras: readonly { status: ParaStatus }[]): number {
  return paras.filter((p) => p.status === 'MEMORIZED' || p.status === 'TESTED').length;
}

// -- Heatmap (last 120 days of Sabaq) -----------------------------------------

export type HeatStatus = EntryStatus | 'NONE';
export interface HeatCell {
  date: string;
  status: HeatStatus;
  grade?: string;
  /** false for padding cells before the first / after the last day. */
  inRange: boolean;
}

const DAY_MS = 86_400_000;
const toUtc = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
};
const toKey = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Buckets the server heatmap into week columns (7 rows each) ending on
 * `endDate`, covering `days` days. `weekStart` 0 = Sunday ... 6 = Saturday
 * (the Bangladeshi school week starts Saturday).
 */
export function bucketHeatmap(
  entries: readonly { date: string; status: EntryStatus; grade?: string }[],
  endDate: string,
  days = 120,
  weekStart = 6,
): HeatCell[][] {
  const end = toUtc(endDate);
  const start = end - (days - 1) * DAY_MS;
  const byDate = new Map(entries.map((e) => [e.date.slice(0, 10), e]));
  const lead = (new Date(start).getUTCDay() - weekStart + 7) % 7;
  const cells: HeatCell[] = [];
  for (let t = start - lead * DAY_MS; t <= end; t += DAY_MS) {
    const inRange = t >= start;
    const e = inRange ? byDate.get(toKey(t)) : undefined;
    cells.push({ date: toKey(t), status: e?.status ?? 'NONE', grade: e?.grade, inRange });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: toKey(toUtc(cells[cells.length - 1].date) + DAY_MS), status: 'NONE', inRange: false });
  }
  const weeks: HeatCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

export function heatmapCounts(entries: readonly { status: EntryStatus }[]): Record<EntryStatus, number> {
  const c: Record<EntryStatus, number> = { DONE: 0, NOT_READY: 0, ABSENT: 0 };
  for (const e of entries) c[e.status] += 1;
  return c;
}

export const HEAT_TONE: Record<HeatStatus, string> = {
  DONE: 'bg-emerald-500',
  NOT_READY: 'bg-amber-400',
  ABSENT: 'bg-rose-300 dark:bg-rose-400/60',
  NONE: 'bg-slate-200 dark:bg-white/10',
};

// -- Dates --------------------------------------------------------------------

/** Today as YYYY-MM-DD in the given time zone (default Dhaka). */
export function todayKey(timeZone = 'Asia/Dhaka', now: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function monthKeyOf(date: string): string {
  return date.slice(0, 7);
}

/**
 * Hijri (Umm al-Qura) date for a YYYY-MM-DD key, or null when the browser has
 * no such calendar (older engines silently fall back to Gregorian).
 */
export function hijriLabel(date: string, lang: 'en' | 'bn' = 'en', numerals: 'latn' | 'beng' = 'latn'): string | null {
  try {
    const locale = `${lang === 'bn' ? 'bn-BD' : 'en-GB'}-u-nu-${numerals}`;
    const fmt = new Intl.DateTimeFormat(locale, { calendar: 'islamic-umalqura', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    if (!/islamic/.test(fmt.resolvedOptions().calendar ?? '')) return null;
    const d = new Date(`${date}T12:00:00Z`);
    if (Number.isNaN(d.getTime())) return null;
    return fmt.format(d);
  } catch {
    return null;
  }
}

/** Percent 0..100 with one decimal at most, clamped. */
export function clampPercent(p: number | null | undefined): number {
  if (p == null || !Number.isFinite(p)) return 0;
  return Math.min(100, Math.max(0, Math.round(p * 10) / 10));
}
