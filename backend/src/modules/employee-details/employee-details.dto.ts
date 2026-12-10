import { z } from 'zod';
import { banglaNameSchema, nidSchema, optEnum, optText } from '../../utils/bdFields';

// =============================================================================
// Track D — Bangladesh official details for a teacher or staff member
// =============================================================================

export const EMPLOYMENT_TYPES = ['PERMANENT', 'PART_TIME', 'GUEST', 'CONTRACT'] as const;
export const MPO_STATUSES = ['MPO', 'NON_MPO', 'GOVT'] as const;
export const DEGREES = ['SSC', 'DAKHIL', 'HSC', 'ALIM', 'DIPLOMA', 'HONOURS', 'FAZIL', 'MASTERS', 'KAMIL', 'DAWRA', 'BED', 'MED', 'PHD', 'OTHER'] as const;

const optDate = z.preprocess(
  (v) => (v === '' ? null : v),
  z.coerce.date().nullable().optional(),
);

export const EducationRowDto = z.object({
  degree: z.enum(DEGREES),
  institution: optText(200),
  board: optText(120), // board or university
  subject: optText(120),
  passingYear: z.coerce.number().int().min(1950).max(2100).nullable().optional(),
  result: optText(40), // GPA / CGPA / class / division
});

export const UpsertEmployeeDetailDto = z.object({
  nameBn: banglaNameSchema,
  fatherNameEn: optText(150),
  fatherNameBn: banglaNameSchema,
  motherNameEn: optText(150),
  motherNameBn: banglaNameSchema,
  nidNumber: nidSchema,
  employmentType: optEnum([...EMPLOYMENT_TYPES]),
  firstJoiningDate: optDate,
  mpoStatus: optEnum([...MPO_STATUSES]),
  mpoIndexNumber: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().regex(/^[A-Za-z0-9-]{1,20}$/, 'MPO index: letters, digits or dashes (max 20)').nullable().optional(),
  ),
  mpoEnlistingDate: optDate,
  payScaleGrade: z.preprocess(
    (v) => (v === '' ? null : typeof v === 'number' ? String(v) : v),
    z.string().trim().regex(/^([1-9]|1\d|20)$/, 'Pay grade is 1 to 20').nullable().optional(),
  ),
  bankName: optText(120),
  bankBranchName: optText(120),
  bankRoutingNumber: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().regex(/^\d{9}$/, 'Routing number must be 9 digits').nullable().optional(),
  ),
  bankAccountName: optText(150),
  bankAccountNumber: z.preprocess(
    (v) => (v === '' ? null : v),
    z.string().trim().regex(/^[0-9-]{6,24}$/, 'Account number: 6 to 24 digits').nullable().optional(),
  ),
  educationHistory: z.array(EducationRowDto).max(12).nullable().optional(),
});

export const UserIdParamDto = z.object({ userId: z.string().min(1) });

export type UpsertEmployeeDetailDtoType = z.infer<typeof UpsertEmployeeDetailDto>;

export const EMPLOYEE_NID_FIELDS = ['nidNumber'] as const;
export const EMPLOYEE_BANK_FIELDS = ['bankName', 'bankBranchName', 'bankRoutingNumber', 'bankAccountName', 'bankAccountNumber'] as const;
