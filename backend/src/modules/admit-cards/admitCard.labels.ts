// =============================================================================
// Admit card labels in English, Bangla or both (pure; unit-tested in
// tests/admitcard-logic.test.ts). The school picks the language when printing.
// =============================================================================

export type CardLang = 'en' | 'bn' | 'both';

export const CARD_LABELS = {
  title: ['ADMIT CARD', 'প্রবেশপত্র'],
  name: ['Name', 'নাম'],
  studentId: ['Student ID', 'আইডি'],
  class: ['Class', 'শ্রেণি'],
  roll: ['Roll', 'রোল'],
  seat: ['Seat', 'আসন'],
  photo: ['Photo', 'ছবি'],
  date: ['Date', 'তারিখ'],
  day: ['Day', 'বার'],
  subject: ['Subject', 'বিষয়'],
  time: ['Time', 'সময়'],
  noRoutine: ['Exam routine not published yet', 'রুটিন এখনো প্রকাশিত হয়নি'],
  more: ['more - see the full exam routine', 'টি আরও - পূর্ণ রুটিন দেখুন'],
  classTeacher: ['Class teacher', 'শ্রেণি শিক্ষক'],
  head: ['Head of institution', 'প্রতিষ্ঠান প্রধান'],
} as const satisfies Record<string, readonly [string, string]>;

export type CardLabelKey = keyof typeof CARD_LABELS;

export function cardLabel(key: CardLabelKey, lang: CardLang): string {
  const [en, bn] = CARD_LABELS[key];
  return lang === 'en' ? en : lang === 'bn' ? bn : `${en} / ${bn}`;
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Bangla digits when printing in Bangla only; unchanged otherwise. */
export function localDigits(s: string, lang: CardLang): string {
  return lang === 'bn' ? s.replace(/\d/g, (d) => BN_DIGITS[Number(d)]) : s;
}

const DAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

export function dayName(d: Date, lang: CardLang): string {
  const i = new Date(d).getUTCDay();
  return lang === 'bn' ? DAY_BN[i] : DAY_EN[i];
}
