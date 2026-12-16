import { JUZ_COUNT, JUZ_STARTS, SURAHS, TOTAL_AYAHS } from './quran.data';

// =============================================================================
// Hifz (T15) — pure logic: Qur'an position maths, range validation, progress,
// pace, settings defaults, heatmap and monthly rollups. No DB, no Express;
// tested in tests/t15-hifz-logic.test.ts.
// =============================================================================

// ── Position maths ───────────────────────────────────────────────────────────

/** SURAH_OFFSET[s] = ayahs before surah s (1-based surah; index 0 unused). */
const SURAH_OFFSET: number[] = [0, 0];
for (const s of SURAHS) SURAH_OFFSET[s.number + 1] = SURAH_OFFSET[s.number] + s.ayahCount;

export interface Position {
  surah: number;
  ayah: number;
}

export function isValidPosition(surah: number, ayah: number): boolean {
  if (!Number.isInteger(surah) || !Number.isInteger(ayah)) return false;
  if (surah < 1 || surah > SURAHS.length) return false;
  return ayah >= 1 && ayah <= SURAHS[surah - 1].ayahCount;
}

/** 1..6236 — the ayah's place in the whole Qur'an. Throws on an invalid position. */
export function ayahIndex(surah: number, ayah: number): number {
  if (!isValidPosition(surah, ayah)) throw new RangeError(`Invalid ayah ${surah}:${ayah}`);
  return SURAH_OFFSET[surah] + ayah;
}

/** Inverse of ayahIndex. */
export function positionOf(index: number): Position {
  if (!Number.isInteger(index) || index < 1 || index > TOTAL_AYAHS) throw new RangeError(`Invalid ayah index ${index}`);
  let lo = 1;
  let hi = SURAHS.length;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (SURAH_OFFSET[mid] < index) lo = mid;
    else hi = mid - 1;
  }
  return { surah: lo, ayah: index - SURAH_OFFSET[lo] };
}

/** Number of ayahs from → to, both included. 0 for a reversed or invalid range. */
export function ayahsInRange(fromSurah: number, fromAyah: number, toSurah: number, toAyah: number): number {
  if (!isValidPosition(fromSurah, fromAyah) || !isValidPosition(toSurah, toAyah)) return 0;
  const n = ayahIndex(toSurah, toAyah) - ayahIndex(fromSurah, fromAyah) + 1;
  return n > 0 ? n : 0;
}

/** Para (1..30) that holds this ayah. */
export function juzOf(surah: number, ayah: number): number {
  const idx = ayahIndex(surah, ayah);
  let juz = 1;
  for (const j of JUZ_STARTS) {
    if (ayahIndex(j.surah, j.ayah) <= idx) juz = j.juz;
    else break;
  }
  return juz;
}

/** First and last ayah index (1-based, inclusive) of a para. */
export function juzIndexRange(juz: number): { start: number; end: number } {
  if (!isValidPara(juz)) throw new RangeError(`Invalid para ${juz}`);
  const start = ayahIndex(JUZ_STARTS[juz - 1].surah, JUZ_STARTS[juz - 1].ayah);
  const end = juz === JUZ_COUNT ? TOTAL_AYAHS : ayahIndex(JUZ_STARTS[juz].surah, JUZ_STARTS[juz].ayah) - 1;
  return { start, end };
}

export function juzAyahCount(juz: number): number {
  const { start, end } = juzIndexRange(juz);
  return end - start + 1;
}

export function isValidPara(n: unknown): n is number {
  return typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= JUZ_COUNT;
}

/** Percent (0..100, one decimal) of the Qur'an that `ayahs` ayahs make up. */
export function percentOfQuran(ayahs: number): number {
  if (!(ayahs > 0)) return 0;
  return Math.min(100, Math.round((ayahs / TOTAL_AYAHS) * 1000) / 10);
}

/** Ayahs covered by a set of whole paras. */
export function ayahsInParas(paras: Iterable<number>): number {
  let n = 0;
  for (const p of new Set(paras)) if (isValidPara(p)) n += juzAyahCount(p);
  return n;
}

export function percentOfParas(paras: Iterable<number>): number {
  return percentOfQuran(ayahsInParas(paras));
}

// ── Entry validation ─────────────────────────────────────────────────────────

export type EntryType = 'SABAQ' | 'SABQI' | 'MANZIL';
export type EntryStatus = 'DONE' | 'NOT_READY' | 'ABSENT';

export interface EntryShape {
  type: EntryType;
  status: EntryStatus;
  fromSurah?: number | null;
  fromAyah?: number | null;
  toSurah?: number | null;
  toAyah?: number | null;
  para?: number | null;
  pages?: number | null;
  lines?: number | null;
}

/**
 * A human message when the entry's range is not valid, else null.
 *  • A range is all four of from/to surah+ayah, or none.
 *  • It must be real Qur'an positions, in reading order.
 *  • A DONE Sabaq needs a range; a DONE Sabqi/Manzil needs a range or a para.
 *  • NOT_READY / ABSENT entries may carry no range at all.
 */
export function entryProblem(e: EntryShape): string | null {
  const parts = [e.fromSurah, e.fromAyah, e.toSurah, e.toAyah];
  const given = parts.filter((p) => p != null).length;
  if (given !== 0 && given !== 4) return 'Give the full range: from surah and ayah, to surah and ayah';
  if (e.para != null && !isValidPara(e.para)) return 'Para must be a whole number from 1 to 30';
  if (given === 4) {
    const [fs, fa, ts, ta] = parts as number[];
    if (!isValidPosition(fs, fa)) return `Ayah ${fs}:${fa} does not exist`;
    if (!isValidPosition(ts, ta)) return `Ayah ${ts}:${ta} does not exist`;
    if (ayahIndex(ts, ta) < ayahIndex(fs, fa)) return 'The range ends before it starts';
  }
  if (e.status === 'DONE') {
    if (e.type === 'SABAQ' && given !== 4) return 'A completed Sabaq needs a from and to ayah';
    if (e.type !== 'SABAQ' && given !== 4 && e.para == null) return 'Give a range or a para for a completed revision';
  }
  return null;
}

// ── Settings ─────────────────────────────────────────────────────────────────

export interface HifzGrade {
  key: string;
  label: string;
  labelBn: string;
}

export interface HifzConfig {
  usesSabqi: boolean;
  usesManzil: boolean;
  defaultDirection: 'FORWARD' | 'BACKWARD';
  grades: HifzGrade[];
  notifyGuardianOnPara: boolean;
  dailySmsToGuardian: boolean;
}

export const DEFAULT_CONFIG: HifzConfig = {
  usesSabqi: true,
  usesManzil: true,
  defaultDirection: 'BACKWARD',
  grades: [
    { key: 'MUMTAZ', label: 'Excellent', labelBn: 'মুমতাজ' },
    { key: 'JAYYID_JIDDAN', label: 'Very good', labelBn: 'জায়্যিদ জিদ্দান' },
    { key: 'JAYYID', label: 'Good', labelBn: 'জায়্যিদ' },
    { key: 'MAQBUL', label: 'Pass', labelBn: 'মাকবুল' },
    { key: 'REPEAT', label: 'Repeat', labelBn: 'পুনরায়' },
  ],
  notifyGuardianOnPara: true,
  dailySmsToGuardian: false,
};

/** Stored config (possibly partial or malformed) merged over the defaults. */
export function mergeConfig(stored: unknown, patch: Partial<HifzConfig> = {}): HifzConfig {
  const base: HifzConfig = { ...DEFAULT_CONFIG, grades: DEFAULT_CONFIG.grades.map((g) => ({ ...g })) };
  const src = stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Record<string, unknown>) : {};
  const pick = (from: Record<string, unknown>) => {
    if (typeof from.usesSabqi === 'boolean') base.usesSabqi = from.usesSabqi;
    if (typeof from.usesManzil === 'boolean') base.usesManzil = from.usesManzil;
    if (from.defaultDirection === 'FORWARD' || from.defaultDirection === 'BACKWARD') base.defaultDirection = from.defaultDirection;
    if (typeof from.notifyGuardianOnPara === 'boolean') base.notifyGuardianOnPara = from.notifyGuardianOnPara;
    if (typeof from.dailySmsToGuardian === 'boolean') base.dailySmsToGuardian = from.dailySmsToGuardian;
    if (Array.isArray(from.grades)) {
      const grades = from.grades
        .filter((g): g is HifzGrade => !!g && typeof g.key === 'string' && typeof g.label === 'string' && typeof g.labelBn === 'string')
        .map((g) => ({ key: g.key, label: g.label, labelBn: g.labelBn }));
      if (grades.length) base.grades = grades;
    }
  };
  pick(src);
  pick(patch as Record<string, unknown>);
  return base;
}

// ── Dates (all Hifz dates are calendar days, stored as UTC midnight) ─────────

export const DAY_MS = 86_400_000;

export function parseDay(s: string): Date {
  return new Date(`${s}T00:00:00.000Z`);
}
export function dayString(d: Date): string {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: Date, n: number): Date {
  return new Date(d.getTime() + n * DAY_MS);
}
export function todayUtc(now = new Date()): Date {
  return parseDay(dayString(now));
}

/** [first day, first day of next month) for "YYYY-MM". */
export function monthRange(month: string): { start: Date; end: Date } {
  const [y, m] = month.split('-').map(Number);
  return { start: new Date(Date.UTC(y, m - 1, 1)), end: new Date(Date.UTC(y, m, 1)) };
}

// ── Progress ─────────────────────────────────────────────────────────────────

export type ParaStatusOut = 'NOT_STARTED' | 'IN_PROGRESS' | 'MEMORIZED' | 'TESTED';

export interface ParaRow {
  para: number;
  status: 'IN_PROGRESS' | 'MEMORIZED' | 'TESTED';
  completedAt?: Date | null;
  testScore?: number | null;
}

/** Always 30 items; paras with no row are NOT_STARTED. */
export function buildParaGrid(rows: ParaRow[]) {
  const by = new Map(rows.map((r) => [r.para, r]));
  return Array.from({ length: JUZ_COUNT }, (_, i) => {
    const r = by.get(i + 1);
    const out: { para: number; status: ParaStatusOut; completedAt?: string; testScore?: number } = {
      para: i + 1,
      status: r?.status ?? 'NOT_STARTED',
    };
    if (r?.completedAt) out.completedAt = r.completedAt.toISOString();
    if (r?.testScore != null) out.testScore = r.testScore;
    return out;
  });
}

/** B125: the para a student is currently on shows as In progress, not Not started. */
export function markCurrentPara<T extends { para: number; status: ParaStatusOut }>(grid: T[], currentPara: number | null | undefined): T[] {
  if (!currentPara) return grid;
  return grid.map((p) => (p.para === currentPara && p.status === 'NOT_STARTED' ? { ...p, status: 'IN_PROGRESS' as const } : p));
}

export function memorizedParaNumbers(grid: Array<{ para: number; status: string }>): number[] {
  return grid.filter((p) => p.status === 'MEMORIZED' || p.status === 'TESTED').map((p) => p.para);
}

/**
 * Naive pace projection: the last 30 days' new ayahs / 30 per day, applied to
 * what is left (memorised paras counted as done). Null when there is no pace,
 * the Qur'an is complete, or the answer is beyond 40 years.
 */
/** B125: a pace from one or two lessons is noise — wait for this many lesson days. */
export const MIN_PACE_DAYS = 7;

export function estimateCompletion(
  memorizedAyahs: number,
  ayahsLast30Days: number,
  today: Date,
  lessonDaysLast30 = MIN_PACE_DAYS,
): string | null {
  const left = TOTAL_AYAHS - memorizedAyahs;
  if (left <= 0 || ayahsLast30Days <= 0 || lessonDaysLast30 < MIN_PACE_DAYS) return null;
  const days = Math.ceil(left / (ayahsLast30Days / 30));
  if (days > 365 * 40) return null;
  return dayString(addDays(today, days));
}

export interface SabaqLike {
  date: Date;
  status: EntryStatus;
  fromSurah: number | null;
  fromAyah: number | null;
  toSurah: number | null;
  toAyah: number | null;
  grade?: string | null;
}

/** New ayahs covered by DONE Sabaq entries dated within [from, to]. */
export function newAyahsBetween(entries: SabaqLike[], from: Date, to: Date): number {
  let n = 0;
  for (const e of entries) {
    if (e.status !== 'DONE' || e.date < from || e.date > to) continue;
    if (e.fromSurah == null || e.fromAyah == null || e.toSurah == null || e.toAyah == null) continue;
    n += ayahsInRange(e.fromSurah, e.fromAyah, e.toSurah, e.toAyah);
  }
  return n;
}

/** End of the latest DONE Sabaq (by date), as surah/ayah/para. */
export function currentPositionOf(entries: SabaqLike[]) {
  let best: SabaqLike | null = null;
  for (const e of entries) {
    if (e.status !== 'DONE' || e.toSurah == null || e.toAyah == null) continue;
    if (!best || e.date > best.date) best = e;
  }
  if (!best || best.toSurah == null || best.toAyah == null) return null;
  return { surah: best.toSurah, ayah: best.toAyah, para: juzOf(best.toSurah, best.toAyah) };
}

/** Last `days` days (ending today) of Sabaq status, oldest first; days with no entry are omitted. */
export function buildHeatmap(entries: SabaqLike[], today: Date, days = 120) {
  const from = addDays(today, -(days - 1));
  return entries
    .filter((e) => e.date >= from && e.date <= today)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .map((e) => {
      const cell: { date: string; status: EntryStatus; grade?: string } = { date: dayString(e.date), status: e.status };
      if (e.grade) cell.grade = e.grade;
      return cell;
    });
}

// ── Monthly report ───────────────────────────────────────────────────────────

export interface MonthEntry extends SabaqLike {
  type: EntryType;
  mistakes: number;
}

export function monthlyRow(entries: MonthEntry[], parasCompleted: number, gradeKeys: string[]) {
  // A day counts as present when any of the day's entries is not ABSENT.
  const dayState = new Map<string, boolean>(); // date → present
  for (const e of entries) {
    const d = dayString(e.date);
    dayState.set(d, (dayState.get(d) ?? false) || e.status !== 'ABSENT');
  }
  const daysPresent = [...dayState.values()].filter(Boolean).length;
  const daysAbsent = dayState.size - daysPresent;

  const sabaqs = entries.filter((e) => e.type === 'SABAQ');
  const sabaqDays = new Set(sabaqs.filter((e) => e.status === 'DONE').map((e) => dayString(e.date))).size;
  const newAyahs = sabaqs.reduce(
    (n, e) =>
      e.status === 'DONE' && e.fromSurah != null && e.fromAyah != null && e.toSurah != null && e.toAyah != null
        ? n + ayahsInRange(e.fromSurah, e.fromAyah, e.toSurah, e.toAyah)
        : n,
    0,
  );
  const done = entries.filter((e) => e.status === 'DONE');
  const avgMistakes = done.length ? Math.round((done.reduce((n, e) => n + e.mistakes, 0) / done.length) * 100) / 100 : 0;
  const grades: Record<string, number> = Object.fromEntries(gradeKeys.map((k) => [k, 0]));
  for (const e of entries) {
    if (e.grade && e.grade in grades) grades[e.grade] += 1;
  }
  return { daysPresent, daysAbsent, sabaqDays, newAyahs, parasCompleted, avgMistakes, grades };
}
