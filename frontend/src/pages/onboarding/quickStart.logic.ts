/**
 * Day 1 quick start — pure logic (no React, no network). Tested by
 * pages/onboarding/__tests__/quickstart-logic.test.ts. Template keys mirror
 * backend/src/modules/saas/quickStart.templates.ts.
 */

export type InstitutionKind = 'school' | 'madrasa' | 'both' | 'coaching';

export type TemplateKey = 'school_primary' | 'school_high' | 'school_full' | 'madrasa_alia' | 'madrasa_qawmi' | 'coaching';

export interface KindOption {
  value: InstitutionKind;
  label: string;
  hint: string;
}

/** Step 1 choices. Labels are i18n keys (English source text). */
export const KIND_OPTIONS: KindOption[] = [
  { value: 'school', label: 'School', hint: 'Primary or high school, Play to Class 10' },
  { value: 'madrasa', label: 'Madrasa', hint: 'Alia (Ibtedayi, Dakhil) or Qawmi / Hifz. Turns on Madrasa mode.' },
  { value: 'both', label: 'Both', hint: 'A school with a madrasa wing: Madrasa mode on' },
  { value: 'coaching', label: 'Coaching centre', hint: 'Batches such as SSC Batch and HSC Batch' },
];

export interface VariantOption {
  template: TemplateKey;
  label: string;
}

/** Step 2: which ready template fits this kind. First entry is the default. */
export const KIND_VARIANTS: Record<InstitutionKind, VariantOption[]> = {
  school: [
    { template: 'school_full', label: 'Play to Class 10' },
    { template: 'school_primary', label: 'Primary only (Play to Class 5)' },
    { template: 'school_high', label: 'High school only (Class 6 to 10)' },
  ],
  both: [
    { template: 'school_full', label: 'Play to Class 10' },
    { template: 'school_primary', label: 'Primary only (Play to Class 5)' },
    { template: 'school_high', label: 'High school only (Class 6 to 10)' },
  ],
  madrasa: [
    { template: 'madrasa_alia', label: 'Alia madrasa (Ibtedayi 1 to Dakhil 10)' },
    { template: 'madrasa_qawmi', label: 'Qawmi / Hifz (Nurani, Nazera, Hifz, Kitab)' },
  ],
  coaching: [{ template: 'coaching', label: 'SSC, HSC and admission batches' }],
};

export function kindForTemplate(key: TemplateKey | null | undefined): InstitutionKind | null {
  if (!key) return null;
  if (key.startsWith('school')) return 'school';
  if (key.startsWith('madrasa')) return 'madrasa';
  return 'coaching';
}

/** The template to preselect: the server's suggestion when it fits this kind, else the first. */
export function defaultTemplate(kind: InstitutionKind, suggested?: TemplateKey | null): TemplateKey {
  const variants = KIND_VARIANTS[kind];
  return variants.find((v) => v.template === suggested)?.template ?? variants[0].template;
}

/** Madrasa and Both switch Madrasa mode on (Settings → Modules). */
export function turnsOnMadrasa(kind: InstitutionKind): boolean {
  return kind === 'madrasa' || kind === 'both';
}

/** React Query key for GET /saas/quick-start (page and dashboard share it). */
export const QUICK_START_KEY = ['saas', 'quick-start'] as const;

export interface QuickStartCounts {
  classes: number;
  sections: number;
  subjects: number;
  feeHeads: number;
  students: number;
  academicYears: number;
  attendance: number;
  payments: number;
}

export type QuickStartStep = 1 | 2 | 3 | 4;

/** Where to open the page: a school with classes goes straight to students, one with students to next steps. */
export function initialStep(c: Pick<QuickStartCounts, 'classes' | 'students'>): QuickStartStep {
  if (c.students > 0) return 4;
  if (c.classes > 0) return 3;
  return 1;
}

/** Brand-new school: no classes and no students yet (dashboard shows the quick-start card). */
export function isBrandNew(c: { classes: number; students: number }): boolean {
  return c.classes === 0 && c.students === 0;
}

/**
 * Dashboard "Your first day" card: shown once the first student exists (before
 * that the "Add your first student" card shows) until attendance has been taken
 * and one fee collected.
 */
export function showFirstDayCard(c: Pick<QuickStartCounts, 'classes' | 'students' | 'attendance' | 'payments'>): boolean {
  return c.classes > 0 && c.students > 0 && !(c.attendance > 0 && c.payments > 0);
}

export interface NextStep {
  key: 'student' | 'attendance' | 'fee';
  title: string;
  description: string;
  href: string;
  done: boolean;
  /** Fees are locked on the Free plan: show the 30-day trial button instead of a link. */
  locked: boolean;
}

export function nextSteps(c: QuickStartCounts, feesEnabled: boolean): NextStep[] {
  return [
    {
      key: 'student',
      title: 'Add your first student',
      description: 'Add one student, or import your list from Excel.',
      href: '/students/admission',
      done: c.students > 0,
      locked: false,
    },
    {
      key: 'attendance',
      title: 'Take attendance',
      description: 'Mark today’s attendance for one class.',
      href: '/attendance',
      done: c.attendance > 0,
      locked: false,
    },
    {
      key: 'fee',
      title: 'Collect a fee',
      description: 'Take one payment and print the receipt.',
      href: '/fees/collect',
      done: c.payments > 0,
      locked: !feesEnabled,
    },
  ];
}

/**
 * Optional tuition amount typed on step 2. '' → undefined (leave at 0),
 * a whole or decimal number ≥ 0 → the number, anything else → null (invalid).
 * Accepts Bangla digits and thousands commas.
 */
export function parseTuitionAmount(raw: string): number | undefined | null {
  const bnDigits = '০১২৩৪৫৬৭৮৯';
  const s = raw
    .trim()
    .replace(/[০-৯]/g, (d) => String(bnDigits.indexOf(d)))
    .replace(/,/g, '');
  if (s === '') return undefined;
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 10_000_000 ? null : n;
}
