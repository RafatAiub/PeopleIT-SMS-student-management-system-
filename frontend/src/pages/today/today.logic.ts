// =============================================================================
// Principal "Today" screen — pure logic (no React, no i18n store, no network).
// =============================================================================

/** How loudly a card should ask for the principal's attention. */
export type Level = 'clear' | 'info' | 'warning' | 'critical';

export interface Thresholds { warnAt: number; criticalAt: number }

/** 0 (or unknown) is "clear"; otherwise grade by how big the number is. */
export function levelFor(count: number | null | undefined, th: Thresholds): Level {
  if (count === null || count === undefined || !Number.isFinite(count) || count <= 0) return 'clear';
  if (count >= th.criticalAt) return 'critical';
  if (count >= th.warnAt) return 'warning';
  return 'info';
}

/** The worst of several levels (for a card that shows more than one number). */
export function worstLevel(levels: Level[]): Level {
  const order: Level[] = ['clear', 'info', 'warning', 'critical'];
  return levels.reduce<Level>((w, l) => (order.indexOf(l) > order.indexOf(w) ? l : w), 'clear');
}

export const THRESHOLDS = {
  /** Students absent today. */
  absent: { warnAt: 5, criticalAt: 20 },
  /** Students absent several days in a row. */
  streak: { warnAt: 1, criticalAt: 5 },
  /** Staff absent today. */
  staffAbsent: { warnAt: 1, criticalAt: 4 },
  /** Students with overdue fees. */
  overdueStudents: { warnAt: 1, criticalAt: 50 },
  /** Enquiries nobody has contacted yet. */
  uncontacted: { warnAt: 1, criticalAt: 10 },
  /** CRM tasks due today or overdue. */
  tasks: { warnAt: 1, criticalAt: 5 },
  /** Anything waiting for the principal's approval. */
  approvals: { warnAt: 1, criticalAt: 10 },
  /** High-risk students. */
  risk: { warnAt: 1, criticalAt: 10 },
} satisfies Record<string, Thresholds>;

/** Tailwind classes per level, semantic colours (never the brand orange with white text). */
export const LEVEL_STYLE: Record<Level, { dot: string; number: string; chip: string }> = {
  clear: {
    dot: 'bg-emerald-500',
    number: 'text-slate-900 dark:text-slate-50',
    chip: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300',
  },
  info: {
    dot: 'bg-blue-500',
    number: 'text-slate-900 dark:text-slate-50',
    chip: 'bg-blue-50 text-blue-800 dark:bg-blue-500/15 dark:text-blue-300',
  },
  warning: {
    dot: 'bg-amber-500',
    number: 'text-amber-700 dark:text-amber-300',
    chip: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  },
  critical: {
    dot: 'bg-red-500',
    number: 'text-red-700 dark:text-red-300',
    chip: 'bg-red-50 text-red-800 dark:bg-red-500/15 dark:text-red-300',
  },
};

export type DayPeriod = 'morning' | 'afternoon' | 'evening';

export function periodForHour(hour: number): DayPeriod {
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/** Hour (0-23) of `date` in the given IANA time zone. */
export function hourIn(timeZone: string, date: Date = new Date()): number {
  const h = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', hour12: false }).format(date);
  return Number(h) % 24;
}

/** YYYY-MM-DD of `date` in the given time zone (the school's "today"). */
export function dayKeyIn(timeZone: string, date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Long, human date: "Monday, 30 November 2026" / "সোমবার, ৩০ নভেম্বর ২০২৬". */
export function longDate(lang: 'en' | 'bn', numerals: 'latn' | 'beng', timeZone: string, date: Date = new Date()): string {
  const locale = `${lang === 'bn' ? 'bn-BD' : 'en-GB'}-u-nu-${numerals}`;
  return new Intl.DateTimeFormat(locale, { timeZone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

/**
 * Total from a paginated or list response, whichever shape the endpoint uses:
 * `{ meta: { total } }`, `{ total }`, or a plain `data` array.
 */
export function countFrom(resp: unknown): number | null {
  if (!resp || typeof resp !== 'object') return null;
  const r = resp as { meta?: { total?: unknown }; total?: unknown; data?: unknown };
  if (typeof r.meta?.total === 'number') return r.meta.total;
  if (typeof r.total === 'number') return r.total;
  if (Array.isArray(r.data)) return r.data.length;
  if (Array.isArray(resp)) return (resp as unknown[]).length;
  return null;
}

/** Cash-book report (fee-dues) → today's collected amount and number of payments. */
export function cashBookTotals(doc: unknown): { amount: number; payments: number } {
  const t = (doc as { tables?: Array<{ rows?: unknown[]; totals?: Record<string, unknown> | null }> } | null)?.tables?.[0];
  const amount = Number(t?.totals?.amount ?? 0);
  return { amount: Number.isFinite(amount) ? amount : 0, payments: t?.rows?.length ?? 0 };
}

/** Share of the month's billing collected so far, 0-100, or null when nothing was billed. */
export function collectionPercent(collected: number, billed: number): number | null {
  if (!(billed > 0)) return null;
  return Math.min(100, Math.round((collected / billed) * 100));
}

/** Total of several optional counts; null only when every input is unknown. */
export function sumKnown(values: Array<number | null | undefined>): number | null {
  const known = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}
