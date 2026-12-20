// =============================================================================
// Day 1 in 10 minutes — ready templates for a new school, madrasa or coaching
// centre, plus the pure planner that decides what is still missing. No DB here;
// quickStart.service.ts applies the plan. Tested in tests/dayone-*.test.ts.
//
// Subject names match prisma/seed_curriculum.ts so a school that later loads
// the NCTB catalogue does not get near-duplicates.
// =============================================================================

export type QuickStartKind = 'school' | 'madrasa' | 'coaching';

export const QUICK_START_TEMPLATE_KEYS = [
  'school_primary',
  'school_high',
  'school_full',
  'madrasa_alia',
  'madrasa_qawmi',
  'coaching',
] as const;
export type QuickStartTemplateKey = (typeof QUICK_START_TEMPLATE_KEYS)[number];

export interface SubjectSeed {
  name: string;
  nameBn: string;
}

export interface FeeHeadSeed {
  name: string;
  nameBn: string;
  frequency: 'MONTHLY' | 'TERM' | 'ONE_TIME' | 'ANNUAL';
  feeHeadType: string;
  /** The one head that takes the optional tuition amount from the form. */
  tuition?: boolean;
}

export interface QuickStartTemplate {
  key: QuickStartTemplateKey;
  kind: QuickStartKind;
  /** Value stored in Institution.institutionType when it is still empty. */
  institutionType: string;
  classes: string[];
  sections: string[];
  subjects: SubjectSeed[];
  offerings: { classNames: string[]; subjects: string[] }[];
  feeHeads: FeeHeadSeed[];
}

// ── Shared building blocks ───────────────────────────────────────────────────
const S = {
  bangla: { name: 'Bangla', nameBn: 'বাংলা' },
  english: { name: 'English', nameBn: 'ইংরেজি' },
  math: { name: 'Mathematics', nameBn: 'গণিত' },
  science: { name: 'Science', nameBn: 'বিজ্ঞান' },
  bgs: { name: 'Bangladesh and Global Studies', nameBn: 'বাংলাদেশ ও বিশ্বপরিচয়' },
  religion: { name: 'Religious & Moral Education', nameBn: 'ধর্ম ও নৈতিক শিক্ষা' },
  ict: { name: 'Information and Communication Technology', nameBn: 'তথ্য ও যোগাযোগ প্রযুক্তি' },
  physics: { name: 'Physics', nameBn: 'পদার্থবিজ্ঞান' },
  chemistry: { name: 'Chemistry', nameBn: 'রসায়ন' },
  biology: { name: 'Biology', nameBn: 'জীববিজ্ঞান' },
  higherMath: { name: 'Higher Mathematics', nameBn: 'উচ্চতর গণিত' },
  gk: { name: 'General Knowledge', nameBn: 'সাধারণ জ্ঞান' },
  quran: { name: 'Quran Majid & Tajweed', nameBn: 'কুরআন মাজিদ ও তাজবিদ' },
  hadith: { name: 'Hadith Sharif', nameBn: 'হাদিস শরিফ' },
  aqaid: { name: 'Aqaid & Fiqh', nameBn: 'আকাইদ ও ফিকহ' },
  arabic: { name: 'Arabic', nameBn: 'আরবি' },
  nazera: { name: 'Quran (Nazera)', nameBn: 'কুরআন (নাজেরা)' },
  tajweed: { name: 'Tajweed', nameBn: 'তাজবিদ' },
  hifz: { name: 'Hifz (Memorisation)', nameBn: 'হিফজ' },
  fiqh: { name: 'Fiqh', nameBn: 'ফিকহ' },
  urdu: { name: 'Urdu', nameBn: 'উর্দু' },
} satisfies Record<string, SubjectSeed>;

const n = (...subjects: SubjectSeed[]) => subjects.map((s) => s.name);

const ADMISSION: FeeHeadSeed = { name: 'Admission Fee', nameBn: 'ভর্তি ফি', frequency: 'ONE_TIME', feeHeadType: 'ADMISSION' };
const TUITION: FeeHeadSeed = { name: 'Monthly Tuition Fee', nameBn: 'মাসিক বেতন', frequency: 'MONTHLY', feeHeadType: 'TUITION', tuition: true };
const SESSION: FeeHeadSeed = { name: 'Session Fee', nameBn: 'সেশন ফি', frequency: 'ANNUAL', feeHeadType: 'SESSION' };
const EXAM: FeeHeadSeed = { name: 'Exam Fee', nameBn: 'পরীক্ষার ফি', frequency: 'TERM', feeHeadType: 'EXAM' };
const BOARDING: FeeHeadSeed = { name: 'Boarding Fee', nameBn: 'বোর্ডিং ফি', frequency: 'MONTHLY', feeHeadType: 'HOSTEL' };

const PRE_PRIMARY = ['Play', 'Nursery'];
const PRIMARY = ['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5'];
const HIGH = ['Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 10'];

const PRIMARY_OFFERINGS = [
  { classNames: [...PRE_PRIMARY, 'Class 1', 'Class 2'], subjects: n(S.bangla, S.english, S.math) },
  { classNames: ['Class 3', 'Class 4', 'Class 5'], subjects: n(S.bangla, S.english, S.math, S.science, S.bgs, S.religion) },
];
const HIGH_OFFERINGS = [{ classNames: HIGH, subjects: n(S.bangla, S.english, S.math, S.science, S.bgs, S.religion, S.ict) }];
const PRIMARY_SUBJECTS = [S.bangla, S.english, S.math, S.science, S.bgs, S.religion];
const HIGH_SUBJECTS = [...PRIMARY_SUBJECTS, S.ict];
const SCHOOL_FEES = [ADMISSION, TUITION, SESSION, EXAM];

const IBTEDAYI = ['Ibtedayi 1', 'Ibtedayi 2', 'Ibtedayi 3', 'Ibtedayi 4', 'Ibtedayi 5'];
const DAKHIL = ['Dakhil 6', 'Dakhil 7', 'Dakhil 8', 'Dakhil 9', 'Dakhil 10'];

export const QUICK_START_TEMPLATES: Record<QuickStartTemplateKey, QuickStartTemplate> = {
  school_primary: {
    key: 'school_primary',
    kind: 'school',
    institutionType: 'PRIMARY',
    classes: [...PRE_PRIMARY, ...PRIMARY],
    sections: ['A', 'B'],
    subjects: PRIMARY_SUBJECTS,
    offerings: PRIMARY_OFFERINGS,
    feeHeads: SCHOOL_FEES,
  },
  school_high: {
    key: 'school_high',
    kind: 'school',
    institutionType: 'SECONDARY',
    classes: HIGH,
    sections: ['A', 'B'],
    subjects: HIGH_SUBJECTS,
    offerings: HIGH_OFFERINGS,
    feeHeads: SCHOOL_FEES,
  },
  school_full: {
    key: 'school_full',
    kind: 'school',
    institutionType: 'SECONDARY',
    classes: [...PRE_PRIMARY, ...PRIMARY, ...HIGH],
    sections: ['A', 'B'],
    subjects: HIGH_SUBJECTS,
    offerings: [...PRIMARY_OFFERINGS, ...HIGH_OFFERINGS],
    feeHeads: SCHOOL_FEES,
  },
  madrasa_alia: {
    key: 'madrasa_alia',
    kind: 'madrasa',
    institutionType: 'DAKHIL_ALIM',
    classes: [...IBTEDAYI, ...DAKHIL],
    sections: ['A'],
    subjects: [S.quran, S.hadith, S.aqaid, S.arabic, S.bangla, S.english, S.math, S.science, S.bgs, S.ict],
    offerings: [
      { classNames: ['Ibtedayi 1', 'Ibtedayi 2'], subjects: n(S.quran, S.arabic, S.bangla, S.english, S.math) },
      { classNames: ['Ibtedayi 3', 'Ibtedayi 4', 'Ibtedayi 5'], subjects: n(S.quran, S.arabic, S.aqaid, S.bangla, S.english, S.math, S.science, S.bgs) },
      { classNames: DAKHIL, subjects: n(S.quran, S.hadith, S.aqaid, S.arabic, S.bangla, S.english, S.math, S.science, S.bgs, S.ict) },
    ],
    feeHeads: SCHOOL_FEES,
  },
  madrasa_qawmi: {
    key: 'madrasa_qawmi',
    kind: 'madrasa',
    institutionType: 'QAWMI',
    classes: ['Nurani', 'Nazera', 'Hifz', 'Kitab 1', 'Kitab 2', 'Kitab 3'],
    sections: ['A'],
    subjects: [S.nazera, S.tajweed, S.hifz, S.arabic, S.fiqh, S.urdu, S.bangla, S.english, S.math],
    offerings: [
      { classNames: ['Nurani'], subjects: n(S.tajweed, S.bangla, S.math) },
      { classNames: ['Nazera'], subjects: n(S.nazera, S.tajweed, S.bangla, S.math) },
      { classNames: ['Hifz'], subjects: n(S.hifz, S.tajweed) },
      { classNames: ['Kitab 1', 'Kitab 2', 'Kitab 3'], subjects: n(S.arabic, S.fiqh, S.urdu, S.bangla, S.english, S.math) },
    ],
    feeHeads: [ADMISSION, TUITION, EXAM, BOARDING],
  },
  coaching: {
    key: 'coaching',
    kind: 'coaching',
    institutionType: 'COACHING',
    classes: ['SSC Batch', 'HSC Batch', 'Admission Batch'],
    sections: ['Morning', 'Evening'],
    subjects: [S.math, S.higherMath, S.physics, S.chemistry, S.biology, S.english, S.ict, S.gk],
    offerings: [
      { classNames: ['SSC Batch'], subjects: n(S.math, S.higherMath, S.physics, S.chemistry, S.biology, S.english) },
      { classNames: ['HSC Batch'], subjects: n(S.physics, S.chemistry, S.biology, S.higherMath, S.english, S.ict) },
      { classNames: ['Admission Batch'], subjects: n(S.physics, S.chemistry, S.math, S.biology, S.english, S.gk) },
    ],
    feeHeads: [
      ADMISSION,
      { name: 'Monthly Fee', nameBn: 'মাসিক ফি', frequency: 'MONTHLY', feeHeadType: 'TUITION', tuition: true },
      { name: 'Course Fee', nameBn: 'কোর্স ফি', frequency: 'ONE_TIME', feeHeadType: 'OTHER' },
      { name: 'Model Test Fee', nameBn: 'মডেল টেস্ট ফি', frequency: 'ONE_TIME', feeHeadType: 'EXAM' },
    ],
  },
};

/** Suggest a template from Institution.institutionType (set in Settings → Profile). */
export function templateForInstitutionType(type: string | null | undefined): QuickStartTemplateKey | null {
  switch (type) {
    case 'PRIMARY':
    case 'KINDERGARTEN':
      return 'school_primary';
    case 'SECONDARY':
      return 'school_high';
    case 'SCHOOL_AND_COLLEGE':
    case 'ENGLISH_MEDIUM':
      return 'school_full';
    case 'DAKHIL_ALIM':
      return 'madrasa_alia';
    case 'QAWMI':
      return 'madrasa_qawmi';
    case 'COACHING':
      return 'coaching';
    default:
      return null;
  }
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** Names match when they differ only in case or spacing. */
export function sameName(a: string, b: string): boolean {
  return norm(a) === norm(b);
}

/**
 * Bangladesh sessions run January–December. From November (admission season)
 * a new school is preparing next year, so the template creates that session.
 */
export function quickStartSessionFor(now: Date): { label: string; startDate: Date; endDate: Date } {
  const year = now.getUTCMonth() >= 10 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();
  return {
    label: String(year),
    startDate: new Date(Date.UTC(year, 0, 1)),
    endDate: new Date(Date.UTC(year, 11, 31)),
  };
}

export interface ExistingSetup {
  classNames: string[];
  subjectNames: string[];
  feeHeadNames: string[];
  academicYears: number;
}

export interface QuickStartPlan {
  template: QuickStartTemplate;
  classes: string[];
  subjects: SubjectSeed[];
  feeHeads: FeeHeadSeed[];
  offerings: { className: string; subjectName: string; displayOrder: number }[];
  sessionYear: { label: string; startDate: Date; endDate: Date } | null;
  skipped: { classes: string[]; subjects: string[]; feeHeads: string[]; sessionYear: boolean };
}

/** What the template would add to this school, skipping anything that already exists. */
export function planQuickStart(key: QuickStartTemplateKey, existing: ExistingSetup, now: Date): QuickStartPlan {
  const template = QUICK_START_TEMPLATES[key];
  const has = (list: string[]) => {
    const set = new Set(list.map(norm));
    return (name: string) => set.has(norm(name));
  };
  const hasClass = has(existing.classNames);
  const hasSubject = has(existing.subjectNames);
  const hasFee = has(existing.feeHeadNames);

  const offerings = template.offerings.flatMap((o) =>
    o.classNames.flatMap((className) => o.subjects.map((subjectName, i) => ({ className, subjectName, displayOrder: i + 1 }))),
  );

  return {
    template,
    classes: template.classes.filter((c) => !hasClass(c)),
    subjects: template.subjects.filter((s) => !hasSubject(s.name)),
    feeHeads: template.feeHeads.filter((f) => !hasFee(f.name)),
    offerings,
    sessionYear: existing.academicYears > 0 ? null : quickStartSessionFor(now),
    skipped: {
      classes: template.classes.filter(hasClass),
      subjects: template.subjects.filter((s) => hasSubject(s.name)).map((s) => s.name),
      feeHeads: template.feeHeads.filter((f) => hasFee(f.name)).map((f) => f.name),
      sessionYear: existing.academicYears > 0,
    },
  };
}
