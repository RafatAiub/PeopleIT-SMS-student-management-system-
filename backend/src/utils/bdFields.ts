import { z } from 'zod';
import { digitsOf, normalizeBdMobile } from './phone';

// =============================================================================
// Track D — Bangladesh default fields: shared zod rules
// =============================================================================
// NID: 10 digits (smart card), 13 digits (old laminated) or 17 digits (old
// laminated with birth year prefix). Birth registration: 17 digits. Bangla
// name fields must contain Bangla script (spaces, dots and hyphens allowed).
// Every rule accepts null / '' (clears the field), because every column is
// optional.

export const NID_PATTERN = /^(\d{10}|\d{13}|\d{17})$/;
export const BIRTH_REG_PATTERN = /^\d{17}$/;
/** Bangla block U+0980–U+09FF plus spaces and common name punctuation. */
export const BANGLA_NAME_PATTERN = /^[ঀ-৿\s.\-()']+$/;
export const HAS_BANGLA_LETTER = /[ঀ-৿]/;

const emptyToNull = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? null : v);

/** Optional NID; spaces/dashes are stripped before the digit check. */
export const nidSchema = z.preprocess(
  (v) => (typeof v === 'string' ? (v.trim() === '' ? null : v.replace(/[\s-]/g, '')) : v),
  z
    .string()
    .regex(NID_PATTERN, 'NID must be 10, 13 or 17 digits')
    .nullable()
    .optional(),
);

export const birthRegSchema = z.preprocess(
  (v) => (typeof v === 'string' ? (v.trim() === '' ? null : v.replace(/[\s-]/g, '')) : v),
  z
    .string()
    .regex(BIRTH_REG_PATTERN, 'Birth registration number must be 17 digits')
    .nullable()
    .optional(),
);

export const banglaNameSchema = z.preprocess(
  (v) => (typeof v === 'string' ? (v.trim() === '' ? null : v.trim()) : v),
  z
    .string()
    .max(150)
    .refine((s) => BANGLA_NAME_PATTERN.test(s) && HAS_BANGLA_LETTER.test(s), 'Use Bangla script for this name')
    .nullable()
    .optional(),
);

/** Optional short free text; '' becomes null. */
export const optText = (max = 150) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable().optional());

/** Optional value from a fixed list; '' becomes null. */
export const optEnum = <T extends [string, ...string[]]>(values: T) =>
  z.preprocess(emptyToNull, z.enum(values).nullable().optional());

/** Bangladesh post code: 4 digits. */
export const postCodeSchema = z.preprocess(
  emptyToNull,
  z.string().trim().regex(/^\d{4}$/, 'Post code must be 4 digits').nullable().optional(),
);

/**
 * BD mobile number, kept in the local 01XXXXXXXXX form (these columns are
 * contact numbers, not login identifiers, and other code reads them as
 * entered). Accepts +880 / 880 prefixes and spaces; '' becomes null.
 */
export const bdLocalMobileSchema = z.preprocess(
  emptyToNull,
  z
    .string()
    .trim()
    .refine((s) => normalizeBdMobile(s) !== null, 'Enter a BD mobile number like 01XXXXXXXXX')
    .transform((s) => `0${(normalizeBdMobile(s) as string).slice(3)}`)
    .nullable()
    .optional(),
);

/** Required variant (guardian phone). */
export const bdLocalMobileRequired = z
  .string()
  .trim()
  .min(1, 'Phone is required')
  .refine((s) => normalizeBdMobile(s) !== null, 'Enter a BD mobile number like 01XXXXXXXXX')
  .transform((s) => `0${(normalizeBdMobile(s) as string).slice(3)}`);

export const DIVISIONS = ['Barishal', 'Chattogram', 'Dhaka', 'Khulna', 'Mymensingh', 'Rajshahi', 'Rangpur', 'Sylhet'] as const;

/** Structured address (7 parts) with a field prefix, e.g. present / permanent / address. */
export function addressFields<P extends string>(prefix: P) {
  return {
    [`${prefix}Division`]: optEnum([...DIVISIONS] as [string, ...string[]]),
    [`${prefix}District`]: optText(60),
    [`${prefix}Upazila`]: optText(80),
    [`${prefix}Union`]: optText(100),
    [`${prefix}Village`]: optText(200),
    [`${prefix}PostOffice`]: optText(100),
    [`${prefix}PostCode`]: postCodeSchema,
  } as unknown as Record<
    `${P}${'Division' | 'District' | 'Upazila' | 'Union' | 'Village' | 'PostOffice' | 'PostCode'}`,
    z.ZodType<string | null | undefined, z.ZodTypeDef, unknown>
  >;
}

export { digitsOf };
