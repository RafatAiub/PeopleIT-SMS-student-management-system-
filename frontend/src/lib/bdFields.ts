/**
 * Track D: Bangladesh default fields. Shared client-side validation (mirrors
 * the backend rules) and option lists. Error messages go through translate()
 * so they follow the current language; the English text is the i18n key.
 */
import { translate } from '../i18n';

export const NID_RE = /^(\d{10}|\d{13}|\d{17})$/;
export const BIRTH_REG_RE = /^\d{17}$/;
export const BD_MOBILE_RE = /^01[3-9]\d{8}$/;
export const BANGLA_NAME_RE = /^(?=.*[\u0980-\u09FF])[\u0980-\u09FF\s.\-()']+$/;
export const POST_CODE_RE = /^\d{4}$/;
export const CODE_RE = /^[A-Za-z0-9-]{1,20}$/;
export const EIIN_RE = /^\d{4,8}$/;

/** Strip spaces and dashes (NID / birth registration typed with separators). */
export const stripSeparators = (v: string) => v.replace(/[\s-]/g, '');

/** Normalise +8801… / 8801… to 01…; returns the cleaned digits otherwise. */
export function normalizeBdMobile(v: string): string {
  let s = v.replace(/[\s()-]/g, '');
  if (s.startsWith('+880')) s = '0' + s.slice(4);
  else if (s.startsWith('880') && s.length === 13) s = '0' + s.slice(3);
  return s;
}

type Check = (v: string) => string; // '' = ok. Empty input is always ok (fields are optional).

const optional = (test: (v: string) => boolean, msg: string): Check => (v) => {
  const s = v.trim();
  if (!s) return '';
  return test(s) ? '' : translate(msg);
};

export const checkNid = optional((s) => NID_RE.test(stripSeparators(s)), 'NID must be 10, 13 or 17 digits');
export const checkBirthReg = optional((s) => BIRTH_REG_RE.test(stripSeparators(s)), 'Birth registration number must be 17 digits');
export const checkBdMobile = optional((s) => BD_MOBILE_RE.test(normalizeBdMobile(s)), 'Enter a BD mobile number like 01XXXXXXXXX');
export const checkBanglaName = optional((s) => BANGLA_NAME_RE.test(s), 'Use Bangla script for this name');
export const checkPostCode = optional((s) => POST_CODE_RE.test(s), 'Post code must be 4 digits');
export const checkEiin = optional((s) => EIIN_RE.test(s), 'EIIN must be 4 to 8 digits');
export const checkCode = optional((s) => CODE_RE.test(s), 'Use letters, digits and dashes only (up to 20)');

/** Required BD mobile (guardian). */
export const checkBdMobileRequired: Check = (v) =>
  v.trim() ? checkBdMobile(v) : translate('Phone is required');

/** Payload helpers: an empty string clears the field on the server. */
export const clean = (v: string): string => v.trim();
export const cleanDigits = (v: string): string => (v.trim() ? stripSeparators(v) : '');
export const cleanMobile = (v: string): string => (v.trim() ? normalizeBdMobile(v) : '');

export const DIVISIONS = ['Barishal', 'Chattogram', 'Dhaka', 'Khulna', 'Mymensingh', 'Rajshahi', 'Rangpur', 'Sylhet'] as const;
export const DIVISION_LABELS_BN: Record<string, string> = {
  Barishal: 'বরিশাল',
  Chattogram: 'চট্টগ্রাম',
  Dhaka: 'ঢাকা',
  Khulna: 'খুলনা',
  Mymensingh: 'ময়মনসিংহ',
  Rajshahi: 'রাজশাহী',
  Rangpur: 'রংপুর',
  Sylhet: 'সিলেট',
};
/** Division options with the label in the current language. */
export const divisionOptions = (): { value: string; label: string }[] =>
  DIVISIONS.map((d) => ({ value: d, label: translate(d) }));

/** Build `{ value, label }` options from an enum list, translating the labels. */
export const enumOptions = (items: readonly { value: string; label: string }[]) =>
  items.map((o) => ({ value: o.value, label: translate(o.label) }));

export const ADDRESS_PARTS = ['Division', 'District', 'Upazila', 'Union', 'Village', 'PostOffice', 'PostCode'] as const;
export type AddressPrefix = 'present' | 'permanent';

/** The per-student BD fields, as strings in forms. */
export interface BdStudentValues {
  nameBn: string;
  birthRegistrationNo: string;
  fatherNameEn: string;
  fatherNameBn: string;
  motherNameEn: string;
  motherNameBn: string;
  fatherNid: string;
  motherNid: string;
  presentDivision: string;
  presentDistrict: string;
  presentUpazila: string;
  presentUnion: string;
  presentVillage: string;
  presentPostOffice: string;
  presentPostCode: string;
  permanentDivision: string;
  permanentDistrict: string;
  permanentUpazila: string;
  permanentUnion: string;
  permanentVillage: string;
  permanentPostOffice: string;
  permanentPostCode: string;
}

export const BD_STUDENT_KEYS = [
  'nameBn', 'birthRegistrationNo', 'fatherNameEn', 'fatherNameBn', 'motherNameEn', 'motherNameBn', 'fatherNid', 'motherNid',
  ...(['present', 'permanent'] as const).flatMap((p) => ADDRESS_PARTS.map((a) => `${p}${a}`)),
] as (keyof BdStudentValues)[];

export const emptyBdStudent = (): BdStudentValues =>
  Object.fromEntries(BD_STUDENT_KEYS.map((k) => [k, ''])) as unknown as BdStudentValues;

/** Read the BD fields from an API student record (null -> ''). */
export function bdStudentFromApi(s: any): BdStudentValues {
  const out = emptyBdStudent();
  for (const k of BD_STUDENT_KEYS) out[k] = s?.[k] ?? '';
  return out;
}

/** Validation errors for the BD student fields, keyed by field name. */
export function validateBdStudent(v: BdStudentValues, nidHidden = false): Record<string, string> {
  const errs: Record<string, string> = {};
  const put = (k: string, e: string) => { if (e) errs[k] = e; };
  put('nameBn', checkBanglaName(v.nameBn));
  put('fatherNameBn', checkBanglaName(v.fatherNameBn));
  put('motherNameBn', checkBanglaName(v.motherNameBn));
  put('birthRegistrationNo', checkBirthReg(v.birthRegistrationNo));
  if (!nidHidden) {
    put('fatherNid', checkNid(v.fatherNid));
    put('motherNid', checkNid(v.motherNid));
  }
  put('presentPostCode', checkPostCode(v.presentPostCode));
  put('permanentPostCode', checkPostCode(v.permanentPostCode));
  return errs;
}

/** API payload for the BD student fields ('' -> null clears). Hidden NIDs are never sent. */
export function bdStudentPayload(v: BdStudentValues, nidHidden = false): Record<string, string> {
  const out: Record<string, string> = {};
  for (const k of BD_STUDENT_KEYS) {
    if (nidHidden && (k === 'fatherNid' || k === 'motherNid')) continue;
    out[k] = k === 'birthRegistrationNo' || k === 'fatherNid' || k === 'motherNid' ? cleanDigits(v[k]) : clean(v[k]);
  }
  return out;
}

/** Create payload: only filled keys (omit empties). */
export function bdStudentCreatePayload(v: BdStudentValues): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, val] of Object.entries(bdStudentPayload(v))) if (val) out[k] = val;
  return out;
}

/** Copy present address into permanent address. */
export function copyPresentToPermanent(v: BdStudentValues): BdStudentValues {
  const next = { ...v };
  for (const a of ADDRESS_PARTS) (next as any)[`permanent${a}`] = (v as any)[`present${a}`];
  return next;
}

/** Hide-aware display value. */
export const dash = (v: unknown) => (v === null || v === undefined || v === '' ? '-' : String(v));
