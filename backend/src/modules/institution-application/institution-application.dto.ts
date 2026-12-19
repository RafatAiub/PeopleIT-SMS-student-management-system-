import { z } from 'zod';
// Single source of truth for BD phone rules — see utils/phone.ts. The mobile
// validator used to be duplicated here and in the frontend apply page; now
// that the same number is a login identifier, both sides must agree exactly.
import { bdMobileSchema, optionalBdMobileSchema, institutionPhoneSchema } from '../../utils/phone';

export const SubmitApplicationDto = z.object({
  institutionName: z
    .string()
    .trim()
    .min(2, 'Institution name must be at least 2 characters')
    .max(200, 'Institution name must not exceed 200 characters')
    .refine(
      (val) => /^[a-zA-Z0-9\s\-&.,()]*$/.test(val),
      { message: 'Institution name contains invalid characters' },
    ),

  slug: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Institution Code / EIIN must be a numeric value')
    .refine(
      (val) => val.length >= 4 && val.length <= 10,
      { message: 'Institution Code / EIIN must be between 4 and 10 digits' },
    ),

  address: z
    .string()
    .trim()
    .max(500, 'Address must not exceed 500 characters')
    .optional()
    .or(z.literal('')),

  phone: institutionPhoneSchema.optional().or(z.literal('')),

  applicantFirstName: z
    .string()
    .trim()
    .min(1, 'First name is required')
    .max(100, 'First name must not exceed 100 characters')
    .refine(
      (val) => /^[a-zA-Z\s\-']*$/.test(val),
      { message: 'First name should only contain letters, spaces, hyphens, and apostrophes' },
    ),

  applicantLastName: z
    .string()
    .trim()
    .min(1, 'Last name is required')
    .max(100, 'Last name must not exceed 100 characters')
    .refine(
      (val) => /^[a-zA-Z\s\-']*$/.test(val),
      { message: 'Last name should only contain letters, spaces, hyphens, and apostrophes' },
    ),

  applicantEmail: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email address (e.g., name@example.com)')
    .refine(
      (val) => val.length <= 255,
      { message: 'Email address must not exceed 255 characters' },
    ),

  applicantPhone: optionalBdMobileSchema,

  message: z
    .string()
    .trim()
    .max(2000, 'Message must not exceed 2000 characters')
    .optional()
    .or(z.literal('')),
});

export type SubmitApplicationDtoType = z.infer<typeof SubmitApplicationDto>;

export const RejectApplicationDto = z.object({
  reason: z.string().trim().min(5, 'Reason must be at least 5 characters').max(1000),
});

export type RejectApplicationDtoType = z.infer<typeof RejectApplicationDto>;

// 2026-12-20: public self-serve sign-up (no approval). Same name/code rules as the application form.
const personName = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} is required`)
    .max(100, `${label} must not exceed 100 characters`)
    .refine((val) => /^[a-zA-Z\s\-']*$/.test(val), { message: `${label} should only contain letters, spaces, hyphens, and apostrophes` });

export const SignupDto = z.object({
  institutionName: SubmitApplicationDto.shape.institutionName,
  // EIIN is optional: coaching centres have none, so the school gets a generated code.
  slug: SubmitApplicationDto.shape.slug.optional().or(z.literal('')),
  firstName: personName('First name'),
  lastName: personName('Last name'),
  email: SubmitApplicationDto.shape.applicantEmail,
  phone: bdMobileSchema,
  password: z.string().min(8, 'Password must be at least 8 characters').max(128, 'Password is too long'),
  wantTrial: z.boolean().optional().default(false),
});

export type SignupDtoType = z.infer<typeof SignupDto>;

// The random token step 1 gave this browser (see signup.service.ts, review I1).
const signupToken = z.string().trim().min(20, 'Please fill in the form again').max(200);

export const VerifySignupDto = z.object({
  email: SubmitApplicationDto.shape.applicantEmail,
  code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from the email'),
  signupToken,
});
export type VerifySignupDtoType = z.infer<typeof VerifySignupDto>;

export const ResendSignupDto = z.object({ email: SubmitApplicationDto.shape.applicantEmail, signupToken });
export type ResendSignupDtoType = z.infer<typeof ResendSignupDto>;
